import { Effect, Option, Schema } from "effect";
import { musicJob } from "@here/telemetry/music";
import { AppleRecent } from "../../../packages/spotify-api/listening";
import type { ListeningVisibility } from "../../../packages/spotify-api/listening";
import type { Store } from "./poll";

const grant = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      developer: Schema.NonEmptyString,
      user: Schema.NonEmptyString,
      expiry: Schema.Int,
    }),
  ),
);
const recent = Schema.decodeUnknownOption(Schema.fromJsonString(AppleRecent));
const provider = Schema.decodeUnknownOption(
  Schema.Struct({
    data: Schema.Array(
      Schema.Struct({
        type: Schema.String,
        id: Schema.String,
        attributes: Schema.optionalKey(
          Schema.Struct({
            name: Schema.String,
            artistName: Schema.String,
            albumName: Schema.optionalKey(Schema.String),
            url: Schema.optionalKey(Schema.String),
            artwork: Schema.optionalKey(Schema.Struct({ url: Schema.String })),
          }),
        ),
      }),
    ).check(Schema.isMaxLength(30)),
  }),
);
const snapshot = "apple:recent";
const endpoint = "https://api.music.apple.com/v1/me/recent/played/tracks?types=songs&limit=30";

export async function collectApple(
  store: Store,
  now: number,
  send: (url: string, init: RequestInit) => Promise<Response> = fetch,
) {
  const raw = await store.get("apple:grant");
  if (raw === null) {
    return "disabled";
  }
  const auth = grant(raw);
  if (Option.isNone(auth) || auth.value.expiry * 1000 <= now) {
    return "consent-required";
  }
  const response = await send(endpoint, {
    headers: {
      Authorization: `Bearer ${auth.value.developer}`,
      "Music-User-Token": auth.value.user,
    },
    redirect: "manual",
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 401 || response.status === 403) {
    return "consent-required";
  }
  if (!response.ok) {
    return "provider";
  }
  const payload = provider(await response.json());
  if (Option.isNone(payload)) {
    return "provider";
  }
  const songs = payload.value.data.flatMap(({ id, type, attributes }) => {
    if (type !== "songs" || !attributes || !/^\d+$/.test(id)) {
      return [];
    }
    const country = attributes.url?.match(/^https:\/\/music\.apple\.com\/([a-z]{2})\//)?.[1];
    if (!country) {
      return [];
    }
    const artwork = attributes.artwork?.url.replace("{w}", "240").replace("{h}", "240");
    return [
      {
        id,
        title: attributes.name,
        artist: attributes.artistName,
        album: attributes.albumName ?? "",
        url: `https://music.apple.com/${country}/song/${id}`,
        artwork:
          artwork && /^https:\/\/[a-z0-9-]+\.mzstatic\.com\/image\/[a-zA-Z0-9_.%/-]+$/.test(artwork)
            ? artwork
            : null,
      },
    ];
  });
  if (!songs.length && payload.value.data.length) {
    return "provider";
  }
  await store.put(snapshot, JSON.stringify(AppleRecent.make({ checkedAt: now, songs })), {
    expirationTtl: 3600,
  });
  return auth.value.expiry * 1000 - now <= 14 * 86_400_000 ? "renew" : "ok";
}

export async function pollApple(store: Store, now: number) {
  const job = musicJob("apple.recent", "history");
  const result = await collectApple(store, now).catch(() => "provider" as const);
  if (result === "disabled") {
    return;
  }
  if (result === "renew" && Math.floor(now / 60_000) % 1440 === 602) {
    await musicJob("apple.renewal", "authorization").finish(false, "consent-required");
  }
  if (result === "ok" || result === "renew") {
    await job.finish(true);
  } else {
    await job.finish(false, result);
  }
}

export function visibleApple(store: Store, hidden: typeof ListeningVisibility.Type) {
  return Effect.tryPromise(() => store.get(snapshot)).pipe(
    Effect.map((raw) => {
      const page = recent(raw);
      if (Option.isNone(page)) {
        return undefined;
      }
      return {
        checkedAt: page.value.checkedAt,
        songs: page.value.songs.filter(
          (song) =>
            !hidden.artists.includes(song.artist) &&
            !hidden.tracks.includes(`apple:song:${song.id}`) &&
            !hidden.tracks.includes(song.url) &&
            !hidden.albums.some((a) => a.artist === song.artist && a.album === song.album),
        ),
      };
    }),
    Effect.catch(() => Effect.succeed(undefined)),
  );
}
