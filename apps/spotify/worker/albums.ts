import type { D1Database } from "@cloudflare/workers-types";
import { musicJob } from "@here/telemetry/music";
import { makeSpotifyLayer, SpotifyRequest } from "@planetaryescape/opensound";
import { Effect, Schema } from "effect";
import { spotifyBackgroundClient } from "../../../packages/spotify-api/background-client";
import { spotifyCooling } from "../../../packages/spotify-api/cooldown";
import { savedAlbumsPage, syncSavedAlbums } from "../../../packages/spotify-api/saved-albums";
import { historySession } from "../../../packages/spotify-api/token-store";
import type { Store } from "./poll";

class SavedAlbumsFailure extends Schema.TaggedError<SavedAlbumsFailure>()("SavedAlbumsFailure", {
  operation: Schema.Literals(["sync"]),
}) {}

export async function collectSavedAlbums(store: Store, db: D1Database, now: number) {
  if (await spotifyCooling(store, "likes", now)) {
    return;
  }
  const job = musicJob("spotify.albums", "grant");
  try {
    await scanSavedAlbums(store, db, now);
  } catch {
    await job.finish(false);
    throw new Error("Saved albums unavailable");
  }
  await job.finish(true);
}

async function scanSavedAlbums(store: Store, db: D1Database, now: number) {
  const connection = await historySession(store);
  if (!connection?.library) {
    return;
  }
  const owner = await db
    .prepare("select account_id from history_sync where source='spotify'")
    .first("account_id");
  if (owner !== connection.accountId) {
    throw new Error("Spotify library owner mismatch");
  }
  return Effect.fn("Spotify.syncSavedAlbums")(function* () {
    const client = yield* SpotifyRequest;
    return yield* Effect.tryPromise({
      try: (signal) =>
        syncSavedAlbums(store, now, (offset) =>
          Effect.runPromise(
            client.getJsonWithSchema("/me/albums", savedAlbumsPage, {
              query: { limit: 50, offset },
            }),
            { signal },
          ),
        ),
      catch: () => new SavedAlbumsFailure({ operation: "sync" }),
    });
  })().pipe(
    Effect.provide(
      makeSpotifyLayer({
        ...connection.session,
        httpClientLayer: spotifyBackgroundClient(store),
        retry: { maxRetries: 0 },
      }),
    ),
    Effect.timeout("45 seconds"),
    Effect.runPromise,
  );
}
