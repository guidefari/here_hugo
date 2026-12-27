import type { D1Database } from "@cloudflare/workers-types";
import type { MusicFailureDetails } from "@here/telemetry/music";
import { musicJob } from "@here/telemetry/music";
import {
  makeSpotifyLayer,
  SpotifyRequest,
  SpotifyConfigurationError,
  SpotifyHttpError,
  SpotifyParseError,
  SpotifyRateLimitError,
  SpotifyReauthorizationRequired,
  SpotifyStorageError,
  SpotifyTransportError,
} from "@planetaryescape/opensound";
import { Cause, Effect, Schema } from "effect";
import { spotifyBackgroundClient } from "../../../packages/spotify-api/background-client";
import { spotifyCooling } from "../../../packages/spotify-api/cooldown";
import { savedAlbumsPage, syncSavedAlbums } from "../../../packages/spotify-api/saved-albums";
import { historySession } from "../../../packages/spotify-api/token-store";
import type { Store } from "./poll";

class SavedAlbumsFailure extends Schema.TaggedError<SavedAlbumsFailure>()("SavedAlbumsFailure", {
  operation: Schema.Literals(["sync"]),
  cause: Schema.Unknown,
  storageCause: Schema.UndefinedOr(Schema.Unknown),
}) {}

class SavedAlbumsOwnerMismatch extends Schema.TaggedError<SavedAlbumsOwnerMismatch>()(
  "SavedAlbumsOwnerMismatch",
  {},
) {}

class SavedAlbumsStorageFailure extends Schema.TaggedError<SavedAlbumsStorageFailure>()(
  "SavedAlbumsStorageFailure",
  { cause: Schema.Unknown },
) {}

async function storageOperation<A>(read: () => Promise<A>): Promise<A> {
  try {
    return await read();
  } catch (error) {
    throw new SavedAlbumsStorageFailure({ cause: error });
  }
}

type AlbumStage = "grant" | "ownership" | "snapshot_read" | "provider" | "snapshot_write";
type Failure = MusicFailureDetails & {
  reason: "consent-required" | "provider" | "storage" | "account-mismatch" | "timeout";
};

// Inspect only installed typed errors, never messages, URLs, bodies or arbitrary tags.
function failureDetails(error: unknown, stage: AlbumStage): Failure {
  if (
    Schema.is(Schema.instanceOf(SavedAlbumsFailure))(error) &&
    Schema.is(Schema.instanceOf(SavedAlbumsStorageFailure))(error.storageCause)
  ) {
    return { reason: "storage", category: "storage" };
  }
  const cause = Schema.is(Schema.instanceOf(SavedAlbumsFailure))(error) ? error.cause : error;
  if (Schema.is(Schema.instanceOf(SavedAlbumsOwnerMismatch))(cause)) {
    return { reason: "account-mismatch", category: "account-mismatch" };
  }
  if (Cause.isTimeoutError(cause)) {
    return { reason: "timeout", category: "timeout" };
  }
  if (Schema.is(Schema.instanceOf(SpotifyReauthorizationRequired))(cause)) {
    return { reason: "consent-required", category: "consent-required" };
  }
  if (
    Schema.is(Schema.instanceOf(SpotifyStorageError))(cause) ||
    Schema.is(Schema.instanceOf(SavedAlbumsStorageFailure))(cause)
  ) {
    return { reason: "storage", category: "storage" };
  }
  if (Schema.is(Schema.instanceOf(SpotifyTransportError))(cause)) {
    return { reason: "provider", category: "network" };
  }
  if (Schema.is(Schema.instanceOf(SpotifyHttpError))(cause)) {
    return { reason: "provider", category: "http", httpStatus: cause.status };
  }
  if (Schema.is(Schema.instanceOf(SpotifyRateLimitError))(cause)) {
    return { reason: "provider", category: "rate-limit", httpStatus: 429 };
  }
  if (Schema.is(Schema.instanceOf(SpotifyParseError))(cause) || Schema.isSchemaError(cause)) {
    return { reason: stage === "provider" ? "provider" : "storage", category: "schema" };
  }
  if (Schema.is(Schema.instanceOf(SpotifyConfigurationError))(cause)) {
    return { reason: "provider", category: "configuration" };
  }
  return stage === "provider"
    ? { reason: "provider", category: "unknown" }
    : { reason: "storage", category: "unknown" };
}

export async function collectSavedAlbums(store: Store, db: D1Database, now: number) {
  if (await spotifyCooling(store, "likes", now)) {
    return;
  }
  const job = musicJob("spotify.albums", "grant");
  let stage: AlbumStage = "grant";
  const mark = (next: AlbumStage) => {
    if (stage !== next) {
      stage = next;
      job.mark(next);
    }
  };
  try {
    await scanSavedAlbums(store, db, now, mark);
  } catch (error) {
    const { reason, ...details } = failureDetails(error, stage);
    await job.finish(false, reason, details);
    throw new Error("Saved albums unavailable", { cause: error });
  }
  await job.finish(true);
}

async function scanSavedAlbums(
  store: Store,
  db: D1Database,
  now: number,
  mark: (stage: AlbumStage) => void,
) {
  const connection = await storageOperation(() => historySession(store));
  if (!connection?.library) {
    return;
  }
  mark("ownership");
  const owner = await storageOperation(() =>
    db.prepare("select account_id from history_sync where source='spotify'").first("account_id"),
  );
  if (owner !== connection.accountId) {
    throw new SavedAlbumsOwnerMismatch({});
  }
  // Observe the adapter operations rather than introducing telemetry into discovery logic.
  const snapshots: Store = {
    get: (key) => {
      mark("snapshot_read");
      return storageOperation(() => store.get(key));
    },
    put: (key, value, options) => {
      mark("snapshot_write");
      return storageOperation(() => store.put(key, value, options));
    },
  };
  // Cooldown helpers intentionally replace storage exceptions. Retain their typed source
  // per provider attempt, without inspecting the replacement exception's message.
  let backgroundFailure: unknown;
  const backgroundStorage = <A>(operation: () => Promise<A>) =>
    storageOperation(operation).catch((error: unknown) => {
      backgroundFailure = error;
      throw error;
    });
  const background: Store = {
    get: (key) => backgroundStorage(() => store.get(key)),
    put: (key, value, options) => backgroundStorage(() => store.put(key, value, options)),
  };
  mark("snapshot_read");
  return Effect.fn("Spotify.syncSavedAlbums")(function* () {
    const client = yield* SpotifyRequest;
    return yield* Effect.tryPromise({
      try: (signal) =>
        syncSavedAlbums(snapshots, now, (offset) => {
          mark("provider");
          backgroundFailure = undefined;
          return Effect.runPromise(
            client.getJsonWithSchema("/me/albums", savedAlbumsPage, {
              query: { limit: 50, offset },
            }),
            { signal },
          );
        }),
      catch: (cause) =>
        new SavedAlbumsFailure({
          operation: "sync",
          cause,
          // A best-effort cooldown detail write can fail without failing the request.
          // Only attach the marker when the adapter actually rejects as transport.
          storageCause: Schema.is(Schema.instanceOf(SpotifyTransportError))(cause)
            ? backgroundFailure
            : undefined,
        }),
    });
  })().pipe(
    Effect.provide(
      makeSpotifyLayer({
        ...connection.session,
        httpClientLayer: spotifyBackgroundClient(background),
        retry: { maxRetries: 0 },
      }),
    ),
    Effect.timeout("45 seconds"),
    Effect.runPromise,
  );
}
