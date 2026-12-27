import type { D1Database } from "@cloudflare/workers-types";
import { Effect, Option, Schema } from "effect";
import { readSavedLibrary } from "../../../packages/spotify-api/saved-library-d1";
import { liveLikes } from "../../../packages/spotify-api/liked-songs";
import { ListeningUnavailable } from "../../../packages/spotify-api/listening-d1";
import {
  SavedCursor,
  SavedFilter,
  isSpotifyPlaylists,
  savedSearchLimit,
  savedTrackUri,
} from "../../../packages/spotify-api/saved-library";
import type { SavedPage } from "../../../packages/spotify-api/saved-library";
import { albumGroups, artworkFor } from "./artwork";
import type { ArtworkLookup } from "./artwork";
import { listeningVisibility } from "./listening-visibility";
import { appleLibrary } from "./apple-library";
import { liveApple } from "./apple-snapshot";
import { artistLibraryItems, optionalArtistCredits } from "./library-artists";
import type { Store } from "./poll";
import { tagSavedPage } from "./library-tags";

const decodeCursor = Schema.decodeUnknownOption(Schema.fromJsonString(SavedCursor));
const decodeFilter = Schema.decodeUnknownOption(SavedFilter);

export function savedLibrary(
  request: Request,
  binding: D1Database | undefined,
  current: Store,
  artwork?: ArtworkLookup,
) {
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (request.method !== "GET") {
    return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
  }
  const params = new URL(request.url).searchParams;
  const q = (params.get("q") ?? "").trim();
  const selected = decodeFilter({
    q,
    service: params.get("service") ?? "spotify",
    kind: params.get("kind") ?? "track",
  });
  const rawCursor = params.get("cursor");
  if (
    q.length > savedSearchLimit ||
    (rawCursor?.length ?? 0) > 1024 ||
    Option.isNone(selected) ||
    isSpotifyPlaylists(selected.value)
  ) {
    return new Response(null, { status: 400, headers });
  }
  const filter = selected.value;
  const spotifyTrack = filter.service === "spotify" && filter.kind === "track";
  const cursor = rawCursor === null ? Option.some(null) : decodeCursor(rawCursor);
  if (
    Option.isNone(cursor) ||
    (cursor.value &&
      (cursor.value.q !== q ||
        cursor.value.service !== filter.service ||
        cursor.value.kind !== filter.kind ||
        "trackId" in cursor.value.after !== spotifyTrack))
  ) {
    return new Response(null, { status: 400, headers });
  }
  if (!binding) {
    return new Response(null, { status: 503, headers });
  }
  return listeningVisibility(current).pipe(
    Effect.flatMap((hidden): Effect.Effect<typeof SavedPage.Type, ListeningUnavailable> => {
      const archive = readSavedLibrary(binding, { filter, cursor: cursor.value, hidden });
      if (filter.service === "apple_music") {
        return Effect.tryPromise({
          try: () => liveApple(current, filter, cursor.value, hidden),
          catch: () => new ListeningUnavailable(),
        }).pipe(
          Effect.flatMap((page) =>
            page
              ? Effect.succeed(page)
              : archive.pipe(
                  Effect.flatMap((imported) =>
                    Effect.promise(() =>
                      appleLibrary(current, imported, filter.kind).catch(() => imported),
                    ),
                  ),
                ),
          ),
        );
      }
      if (!spotifyTrack) {
        return archive;
      }
      return Effect.tryPromise({
        try: () => liveLikes(current, filter, cursor.value, hidden),
        catch: () => new ListeningUnavailable(),
      }).pipe(
        Effect.flatMap((page): Effect.Effect<typeof SavedPage.Type, ListeningUnavailable> => {
          if (!page) {
            return archive;
          }
          return optionalArtistCredits(current).pipe(
            Effect.map((index) =>
              index ? { ...page, items: artistLibraryItems(page.items, index, hidden) } : page,
            ),
          );
        }),
      );
    }),
    Effect.flatMap((page) =>
      tagSavedPage(page, filter, current, binding).pipe(
        Effect.map((tagged) => ({ ...tagged, tagStatus: "ready" as const })),
        Effect.catchTag("TagsUnavailable", () =>
          Effect.succeed({ ...page, tagStatus: "unavailable" as const }),
        ),
      ),
    ),
    Effect.flatMap((page) => {
      if (!artwork || filter.service !== "spotify") {
        return Effect.succeed(page);
      }
      if (!spotifyTrack) {
        const groups = page.items.flatMap(({ url }) =>
          url && /^https:\/\/open\.spotify\.com\/(album|artist)\/[a-zA-Z0-9]{22}$/.test(url)
            ? [[url.replace("https://open.spotify.com/", "spotify:").replace("/", ":"), url]]
            : [],
        );
        return artworkFor(groups, artwork).pipe(
          Effect.map((found) => ({ ...page, artwork: found })),
        );
      }
      const tracks = page.items.flatMap((track) => {
        const uri = savedTrackUri(track.url);
        return uri ? [{ ...track, uri }] : [];
      });
      return artworkFor(albumGroups(tracks), artwork).pipe(
        Effect.map((found) => ({ ...page, artwork: found })),
      );
    }),
    Effect.match({
      onSuccess: (page) => Response.json(page, { headers }),
      onFailure: () => new Response(null, { status: 503, headers }),
    }),
    Effect.runPromise,
  );
}
