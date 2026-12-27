import type { D1Database } from "@cloudflare/workers-types";
import { Effect, Option, Schema } from "effect";
import { readEntities } from "../../../packages/spotify-api/listening-entities";
import { EntityCursor, EntityKind, monthRange } from "../../../packages/spotify-api/listening";
import type { EntityPage, ListeningVisibility } from "../../../packages/spotify-api/listening";
import type { Store } from "./poll";
import { readCommaNames } from "../../../packages/spotify-api/comma-artists";
import { listeningVisibility } from "./listening-visibility";
import { bandcampReleases, withBandcampLink } from "./bandcamp-releases";
import { loadLikeAssociations, playRefs, withAlbumRankRefs } from "./listening-refs";
import { artworkFor } from "./artwork";
import type { ArtworkLookup } from "./artwork";

const decodeOffset = Schema.decodeUnknownOption(
  Schema.NumberFromString.pipe(
    Schema.check(Schema.isInt(), Schema.isBetween({ minimum: -840, maximum: 840 })),
  ),
);

function withRankRefs(
  page: typeof EntityPage.Type,
  current: Store,
  hidden: typeof ListeningVisibility.Type,
) {
  if (page.kind === "artists" || page.items.length === 0) {
    return Effect.succeed(page);
  }
  return loadLikeAssociations(current, hidden).pipe(
    Effect.map((associations) => ({
      ...page,
      items:
        page.kind === "albums"
          ? withAlbumRankRefs(page.items, associations)
          : page.items.map((item) => {
              const { artistRefs } = playRefs(
                { uri: item.uri ?? "", artist: item.detail, album: "" },
                associations,
              );
              return artistRefs ? { ...item, artistRefs } : item;
            }),
    })),
  );
}

export async function listeningEntities(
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
  const kind = Schema.decodeUnknownOption(EntityKind)(params.get("kind"));
  const month = params.get("month") ?? "";
  const offset = decodeOffset(params.get("offset") ?? "0");
  const rawCursor = params.get("cursor");
  const cursor = rawCursor
    ? Schema.decodeUnknownOption(Schema.fromJsonString(EntityCursor))(rawCursor)
    : Option.some(null);
  if (Option.isNone(kind) || Option.isNone(offset) || Option.isNone(cursor)) {
    return new Response(null, { status: 400, headers });
  }
  const range = monthRange(month, offset.value);
  if (
    !range ||
    range.from > now ||
    (rawCursor?.length ?? 0) > 1024 ||
    (cursor.value &&
      (cursor.value.until < range.from ||
        cursor.value.until >= range.to ||
        cursor.value.until > now ||
        cursor.value.plays < 1 ||
        cursor.value.key.length > 512))
  ) {
    return new Response(null, { status: 400, headers });
  }
  if (!binding) {
    return new Response(null, { status: 503, headers });
  }
  return Effect.all([
    listeningVisibility(current),
    kind.value === "artists" ? readCommaNames(current) : Effect.succeed([]),
  ]).pipe(
    Effect.flatMap(([hidden, commaNames]) =>
      readEntities(binding, {
        commaNames,
        kind: kind.value,
        month,
        from: range.from,
        to: range.to,
        now,
        cursor: cursor.value,
        hidden,
      }).pipe(Effect.flatMap((page) => withRankRefs(page, current, hidden))),
    ),
    Effect.flatMap((page) =>
      Effect.all(
        [
          artwork
            ? artworkFor(
                page.items.map((item) => [item.sample ?? ""]),
                artwork,
              )
            : Effect.succeed(page.artwork),
          bandcampReleases(
            binding,
            page.items.map((item) => item.sample),
          ),
        ],
        { concurrency: "unbounded" },
      ).pipe(
        Effect.map(([found, releases]) => ({
          ...page,
          items: page.items.map((item) => withBandcampLink(item, releases)),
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
