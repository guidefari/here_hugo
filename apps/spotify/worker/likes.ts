import type { D1Database } from "@cloudflare/workers-types";
import { makeSpotifyLayer, SpotifyRequest } from "@planetaryescape/opensound";
import { Effect, Schema } from "effect";
import { historySession } from "../../../packages/spotify-api/token-store";
import { likedPage, syncLikes } from "../../../packages/spotify-api/liked-songs";
import { SavedTrack } from "../../../packages/spotify-api/saved-library";
import type { Store } from "./poll";
import type { Report } from "./monitor/collectors";
import { reportScan } from "./monitor/collectors";

export async function collectLikes(store: Store, db: D1Database, now: number, report: Report) {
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
  const seed = async () => {
    const rows = await db
      .prepare(
        `select track_id as trackId,title,artist,album,saved_at as savedAt from saved_tracks where account_id=? order by saved_at desc,track_id desc`,
      )
      .bind(connection.accountId)
      .all();
    return Schema.decodeUnknownSync(Schema.Array(SavedTrack))(rows.results);
  };
  const action = await Effect.gen(function* () {
    const client = yield* SpotifyRequest;
    return yield* Effect.tryPromise({
      try: (signal) =>
        syncLikes(
          store,
          now,
          (offset) =>
            Effect.runPromise(
              client.getJsonWithSchema("/me/tracks", likedPage, { query: { limit: 50, offset } }),
              { signal },
            ),
          seed,
        ),
      catch: () => new Error("Liked songs unavailable"),
    });
  }).pipe(
    Effect.provide(makeSpotifyLayer({ ...connection.session, retry: { maxRetries: 0 } })),
    Effect.timeout("45 seconds"),
    Effect.runPromise,
  );
  if (!action) {
    return;
  }
  await report("likes");
  await reportScan(report, "spotify", action);
}
