import type { D1Database } from "@cloudflare/workers-types";
import { Effect, Option, Schema } from "effect";
import { readListening } from "../../../packages/spotify-api/listening-d1";
import { ListeningCursor, ListeningDays } from "../../../packages/spotify-api/listening";
import type { Store } from "./poll";
import { readCommaNames } from "../../../packages/spotify-api/comma-artists";
import { albumGroups, artworkFor } from "./artwork";
import type { ArtworkLookup } from "./artwork";
import { listeningVisibility } from "./listening-visibility";
import { bandcampReleases, withBandcampLink } from "./bandcamp-releases";
import { loadLikeAssociations, withAlbumRankRefs, withPlayRefs } from "./listening-refs";

export async function listening(
  request: Request,
  binding: D1Database | undefined,
  current: Store,
  now: number,
  artwork?: ArtworkLookup,
) {
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (request.method !== "GET") {
    return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
  }
  const params = new URL(request.url).searchParams;
  const days = Schema.decodeUnknownOption(ListeningDays)(params.get("days") ?? "30");
  const rawCursor = params.get("cursor");
  const cursor = rawCursor
    ? Schema.decodeUnknownOption(Schema.fromJsonString(ListeningCursor))(rawCursor)
    : Option.some(null);
  if (
    Option.isNone(days) ||
    Option.isNone(cursor) ||
    (rawCursor?.length ?? 0) > 1024 ||
    (cursor.value &&
      (cursor.value.until > now ||
        cursor.value.until < now - 86_400_000 ||
        cursor.value.at > cursor.value.until ||
        cursor.value.at < cursor.value.until - Number(days.value) * 86_400_000))
  ) {
    return new Response(null, { status: 400, headers });
  }
  if (!binding) {
    return new Response(null, { status: 503, headers });
  }
  return Effect.all([listeningVisibility(current), readCommaNames(current)]).pipe(
    Effect.flatMap(([hidden, commaNames]) =>
      Effect.all(
        [
          readListening(binding, {
            days: days.value,
            cursor: cursor.value,
            now,
            hidden,
            commaNames,
          }),
          loadLikeAssociations(current, hidden),
        ],
        { concurrency: "unbounded" },
      ).pipe(
        Effect.map(([page, links]) => ({
          ...page,
          recent: withPlayRefs(page.recent, links),
          albums: withAlbumRankRefs(page.albums, links),
        })),
      ),
    ),
    Effect.flatMap((page) =>
      Effect.all(
        [
          artwork ? artworkFor(albumGroups(page.recent), artwork) : Effect.succeed(page.artwork),
          bandcampReleases(binding, [
            ...page.recent.map((play) => play.uri),
            ...[...page.artists, ...page.albums, ...page.tracks].map((rank) => rank.sample),
          ]),
        ],
        { concurrency: "unbounded" },
      ).pipe(
        Effect.map(([found, releases]) => ({
          ...page,
          recent: page.recent.map((play) => withBandcampLink(play, releases)),
          tracks: page.tracks.map((rank) => withBandcampLink(rank, releases)),
          artwork: { ...found, ...releases.artwork },
        })),
      ),
    ),
    Effect.match({
      onSuccess: (page) => Response.json(page, { headers }),
      onFailure: () => new Response(null, { status: 503, headers }),
    }),
    Effect.runPromise,
  );
}
