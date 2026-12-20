import { Effect, Option, Schema } from "effect";
import { musicJob } from "@here/telemetry/music";
import { AppleRecent } from "../../../packages/spotify-api/listening";
import type { ListeningVisibility } from "../../../packages/spotify-api/listening";
import type { Store } from "./poll";
import type { D1Database } from "@cloudflare/workers-types";
import { recordAppleWindow } from "../../../packages/spotify-api/observations";
import {
  AppleListener,
  artworkUrl,
  reconcileWindow,
} from "@planetaryescape/opensound/apple-effect";
import { appleFetch, grant, listener } from "./apple-client";

const Snapshot = Schema.Struct({
  ...AppleRecent.fields,
  changedAt: Schema.optionalKey(Schema.Int),
});
const recent = Schema.decodeUnknownOption(Schema.fromJsonString(Snapshot));
const activityWindow = 300_000;

function activity(
  previous: typeof Snapshot.Type | undefined,
  songs: (typeof AppleRecent.Type)["songs"],
  now: number,
) {
  if (!previous?.songs.length || !songs.length || now - previous.checkedAt > activityWindow) {
    return undefined;
  }
  const before = previous.songs;
  const added = reconcileWindow(before, songs);
  if (added === 0) {
    return previous.changedAt;
  }
  if (added !== null || !before.some((song) => song.id === songs[0]?.id)) {
    return now;
  }
  return songs[0]?.id === before[0]?.id ? previous.changedAt : undefined;
}
const snapshot = "apple:recent";

export async function collectApple(
  store: Store,
  now: number,
  send: (url: string, init: RequestInit) => Promise<Response> = fetch,
  observations?: D1Database,
) {
  const raw = await store.get("apple:grant");
  if (raw === null) {
    return "disabled";
  }
  const auth = grant(raw);
  if (Option.isNone(auth) || auth.value.expiry * 1000 <= now) {
    return "consent-required";
  }
  const data = await Effect.flatMap(AppleListener, (client) => client.recentlyPlayed()).pipe(
    Effect.provide(listener(auth.value)),
    appleFetch(send),
    Effect.match({
      onFailure: (error) =>
        error._tag === "AppleHttpError" && [401, 403].includes(error.status)
          ? "consent-required"
          : "provider",
      onSuccess: (items) => items,
    }),
    Effect.runPromise,
  );
  if (typeof data === "string") {
    return data;
  }
  const songs = data.flatMap(({ id, type, attributes }) => {
    if (type !== "songs" || !attributes?.artistName || !/^\d+$/.test(id)) {
      return [];
    }
    const country = attributes.url?.match(/^https:\/\/music\.apple\.com\/([a-z]{2})\//)?.[1];
    if (!country) {
      return [];
    }
    return [
      {
        id,
        title: attributes.name,
        artist: attributes.artistName,
        album: attributes.albumName ?? "",
        url: `https://music.apple.com/${country}/song/${id}`,
        artwork: artworkUrl(attributes.artwork?.url ?? "", 240),
      },
    ];
  });
  if (!songs.length && data.length) {
    return "provider";
  }
  const page = AppleRecent.make({ checkedAt: now, songs });
  if (observations) {
    await recordAppleWindow(observations, page).catch(() =>
      Effect.runPromise(Effect.logWarning("Apple observation storage failed")),
    );
  }
  const previous = Option.getOrUndefined(recent(await store.get(snapshot)));
  if (previous && previous.checkedAt >= now) {
    return "ok";
  }
  const changedAt = activity(previous, songs, now);
  await store.put(snapshot, JSON.stringify({ ...page, changedAt }), {
    expirationTtl: 3600,
  });
  return auth.value.expiry * 1000 - now <= 14 * 86_400_000 ? "renew" : "ok";
}

export async function pollApple(store: Store, now: number, observations?: D1Database) {
  const job = musicJob("apple.recent", "history");
  const result = await collectApple(store, now, fetch, observations).catch(
    () => "provider" as const,
  );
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

function visible(
  song: (typeof AppleRecent.Type)["songs"][number],
  hidden: typeof ListeningVisibility.Type,
) {
  return (
    !hidden.artists.includes(song.artist) &&
    !hidden.tracks.includes(`apple:song:${song.id}`) &&
    !hidden.tracks.includes(song.url) &&
    !hidden.albums.some((a) => a.artist === song.artist && a.album === song.album)
  );
}

export async function recentAppleTrack(
  store: Store,
  hidden: typeof ListeningVisibility.Type,
  now: number,
) {
  const page = Option.getOrUndefined(recent(await store.get(snapshot).catch(() => null)));
  const song = page?.songs[0];
  if (
    !song ||
    !page?.changedAt ||
    page.changedAt > now ||
    now - page.changedAt >= activityWindow ||
    !visible(song, hidden)
  ) {
    return null;
  }
  const { title, artist, album, artwork, url } = song;
  return { title, artist, album, artwork, url };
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
        songs: page.value.songs.filter((song) => visible(song, hidden)),
      };
    }),
    Effect.catch(() => Effect.succeed(undefined)),
  );
}
