import type { D1Database } from "@cloudflare/workers-types";
import { Effect, Option, Schema } from "effect";
import { ListeningCursor } from "../../../packages/spotify-api/listening";
import { readListeningArchive } from "../../../packages/spotify-api/listening-archive-d1";
import { albumGroups, artworkFor } from "./artwork";
import type { ArtworkLookup } from "./artwork";
import { listeningVisibility } from "./listening-visibility";
import { visibleApple } from "./apple";
import { playedLabels } from "./bandcamp-played-labels";
import { bandcampReleases, withBandcampLink, withLabel } from "./bandcamp-releases";
import { loadLikeAssociations, withPlayRefs } from "./listening-refs";
import type { Store } from "./poll";

const decodeCursor = Schema.decodeUnknownOption(Schema.fromJsonString(ListeningCursor));

export function listeningArchive(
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
  const rawCursor = new URL(request.url).searchParams.get("cursor");
  const cursor = rawCursor === null ? Option.some(null) : decodeCursor(rawCursor);
  if (
    (rawCursor?.length ?? 0) > 1024 ||
    Option.isNone(cursor) ||
    (cursor.value && (cursor.value.until > now || cursor.value.at > cursor.value.until))
  ) {
    return new Response(null, { status: 400, headers });
  }
  if (!binding) {
    return new Response(null, { status: 503, headers });
  }
  return listeningVisibility(current).pipe(
    Effect.flatMap((hidden) =>
      Effect.all(
        [
          readListeningArchive(binding, { cursor: cursor.value, now, hidden }),
          visibleApple(current, hidden),
          loadLikeAssociations(current, hidden),
        ],
        { concurrency: "unbounded" },
      ).pipe(
        Effect.map(([page, apple, links]) => {
          const withRefs = { ...page, recent: withPlayRefs(page.recent, links) };
          return apple?.songs.length ? { ...withRefs, apple } : withRefs;
        }),
      ),
    ),
    Effect.flatMap((page) =>
      Effect.all(
        [
          artwork ? artworkFor(albumGroups(page.recent), artwork) : Effect.succeed(page.artwork),
          bandcampReleases(
            binding,
            page.recent.map((play) => play.uri),
          ),
          playedLabels(
            current,
            page.recent.map((play) => play.uri),
          ),
        ],
        { concurrency: "unbounded" },
      ).pipe(
        Effect.map(([found, releases, labels]) => ({
          ...page,
          recent: page.recent.map((play) => withLabel(withBandcampLink(play, releases), labels)),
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
