import type { D1Database } from "@cloudflare/workers-types";
import { musicJob } from "@here/telemetry/music";
import { makeSpotifyLayer, SpotifyRequest } from "@planetaryescape/opensound";
import { Effect, Match, Schema } from "effect";
import { historySession } from "../../../packages/spotify-api/token-store";
import { likedPage, syncLikes } from "../../../packages/spotify-api/liked-songs";
import { SavedTrack } from "../../../packages/spotify-api/saved-library";
import type { Store } from "./poll";
import type { Report } from "./monitor/collectors";
import { reconcileLikedMembership } from "../../../packages/spotify-api/liked-membership";
import { spotifyCooling } from "../../../packages/spotify-api/cooldown";
import { spotifyBackgroundClient } from "../../../packages/spotify-api/background-client";

class LibraryFailure extends Schema.TaggedError<LibraryFailure>()("LibraryFailure", {
  operation: Schema.Literals(["discovery", "membership", "checkpoint"]),
}) {}

export async function collectLikes(store: Store, db: D1Database, now: number, report: Report) {
  if (await spotifyCooling(store, "likes", now)) {
    return;
  }
  const job = musicJob("spotify.likes", "grant");
  try {
    const action = await scanLikes(store, db, now, job, report);
    if (!action) {
      return;
    }
    await Match.value(action).pipe(
      Match.when({ status: "idle" }, () => undefined),
      Match.when({ status: "checked" }, (result) =>
        report("spotify", result.cycleComplete ? "complete" : "progress"),
      ),
      Match.exhaustive,
    );
  } catch {
    await job.finish(false);
    throw new Error("Liked songs unavailable");
  }
  await job.finish(true);
}

async function scanLikes(
  store: Store,
  db: D1Database,
  now: number,
  job: ReturnType<typeof musicJob>,
  report: Report,
) {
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
  job.mark("snapshot");
  const seed = async () => {
    const rows = await db
      .prepare(
        `select track_id as trackId,title,artist,album,saved_at as savedAt from saved_tracks where account_id=? order by saved_at desc,track_id desc`,
      )
      .bind(connection.accountId)
      .all();
    return Schema.decodeUnknownSync(Schema.Array(SavedTrack))(rows.results);
  };
  return Effect.fn("Spotify.syncSavedLibrary")(function* () {
    const client = yield* SpotifyRequest;
    const action = yield* Effect.tryPromise({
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
      catch: () => new LibraryFailure({ operation: "discovery" }),
    });
    if (action === undefined) {
      return;
    }
    yield* Effect.tryPromise({
      try: () => report("likes"),
      catch: () => new LibraryFailure({ operation: "checkpoint" }),
    });
    job.mark("membership");
    return yield* Effect.tryPromise({
      try: (signal) =>
        reconcileLikedMembership(store, now, (ids) =>
          Effect.runPromise(
            client.getJsonWithSchema("/me/library/contains", Schema.Array(Schema.Boolean), {
              query: { uris: ids.map((id) => `spotify:track:${id}`).join(",") },
            }),
            { signal },
          ),
        ),
      catch: () => new LibraryFailure({ operation: "membership" }),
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
