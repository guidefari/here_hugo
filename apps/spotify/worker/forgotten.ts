import type { D1Database } from "@cloudflare/workers-types";
import { Effect, Option, Schema } from "effect";
import { readForgottenAlbums } from "../../../packages/spotify-api/forgotten-albums-d1";
import {
  ForgottenAlbum,
  ForgottenPage,
  forgottenPicks,
  hiddenListeningTrack,
  listeningLink,
} from "../../../packages/spotify-api/listening";
import { ListeningUnavailable } from "../../../packages/spotify-api/listening-d1";
import { memoizeByRaw } from "./hot-cache";
import { listeningVisibility } from "./listening-visibility";
import { loadLikeAssociations, withAlbumRankRefs } from "./listening-refs";
import type { Store } from "./poll";

export const forgottenKey = "listening:forgotten:v1";
const daily = 86_400_000;

const Saved = Schema.fromJsonString(
  Schema.Struct({ computed: Schema.Int, albums: Schema.Array(ForgottenAlbum) }),
);
const decodeSavedRaw = memoizeByRaw(Schema.decodeUnknownOption(Saved));
const decodeSaved = (raw: string | null) => (raw === null ? Option.none() : decodeSavedRaw(raw));

export async function findForgottenAlbums(store: Store, db: D1Database, now: number) {
  const saved = decodeSaved(await store.get(forgottenKey));
  if (Option.isSome(saved) && saved.value.computed > now - daily) {
    return;
  }
  const albums = await listeningVisibility(store).pipe(
    Effect.flatMap((hidden) => readForgottenAlbums(db, { now, hidden })),
    Effect.runPromise,
  );
  await store.put(forgottenKey, JSON.stringify({ computed: now, albums }));
}

function rankFor(day: string, album: typeof ForgottenAlbum.Type) {
  let hash = 7;
  for (const letter of `${day}:${album.title}:${album.detail}`) {
    hash = (hash * 31 + (letter.codePointAt(0) ?? 0)) % 1_000_000_007;
  }
  return (hash * 48_271) % 1_000_000_007;
}

export function forgottenAlbums(request: Request, current: Store, now: number) {
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (request.method !== "GET") {
    return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
  }
  const everything = new URL(request.url).searchParams.get("list") === "all";
  const day = new Date(now).toISOString().slice(0, 10);
  return Effect.gen(function* () {
    const [hidden, raw] = yield* Effect.all(
      [
        listeningVisibility(current),
        Effect.tryPromise({
          try: () => current.get(forgottenKey),
          catch: () => new ListeningUnavailable(),
        }),
      ],
      { concurrency: "unbounded" },
    );
    const saved = Option.getOrNull(decodeSaved(raw));
    const ranked = (saved?.albums ?? [])
      .filter(
        ({ title, detail, sample }) =>
          !detail.split(", ").some((name) => hidden.artists.includes(name)) &&
          !hiddenListeningTrack(
            { artist: detail, album: title, url: listeningLink(sample) },
            hidden,
          ),
      )
      .map((album) => ({ album, rank: rankFor(day, album) }))
      .sort((a, b) => a.rank - b.rank)
      .map(({ album }) => album);
    const albums = everything ? ranked : ranked.slice(0, forgottenPicks);
    const links = albums.length ? yield* loadLikeAssociations(current, hidden) : null;
    const page = ForgottenPage.make({
      albums: withAlbumRankRefs(albums, links),
    });
    return Response.json(page, { headers });
  }).pipe(
    Effect.catch(() => Effect.succeed(new Response(null, { status: 503, headers }))),
    Effect.runPromise,
  );
}
