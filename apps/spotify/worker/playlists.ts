import { musicJob } from "@here/telemetry/music";
import { makeSpotifyLayer, SpotifyRequest } from "@planetaryescape/opensound";
import { Effect, Schema } from "effect";
import { spotifyBackgroundClient } from "../../../packages/spotify-api/background-client";
import { spotifyCooling } from "../../../packages/spotify-api/cooldown";
import { playlistPage, syncPlaylists } from "../../../packages/spotify-api/playlist-sync";
import { historySession } from "../../../packages/spotify-api/token-store";
import type { Store } from "./poll";

class PlaylistsFailure extends Schema.TaggedError<PlaylistsFailure>()("PlaylistsFailure", {
  operation: Schema.Literals(["sync"]),
}) {}

export async function collectPlaylists(store: Store, now: number) {
  if (await spotifyCooling(store, "likes", now)) {
    return;
  }
  const connection = await historySession(store);
  if (!connection?.playlists) {
    return;
  }
  const job = musicJob("spotify.playlists", "grant");
  try {
    await scanPlaylists(store, now, connection);
  } catch {
    await job.finish(false);
    throw new Error("Playlists unavailable");
  }
  await job.finish(true);
}

function scanPlaylists(
  store: Store,
  now: number,
  connection: NonNullable<Awaited<ReturnType<typeof historySession>>>,
) {
  return Effect.fn("Spotify.syncPlaylists")(function* () {
    const client = yield* SpotifyRequest;
    return yield* Effect.tryPromise({
      try: (signal) =>
        syncPlaylists(store, { now, accountId: connection.accountId }, (offset) =>
          Effect.runPromise(
            client.getJsonWithSchema("/me/playlists", playlistPage, {
              query: { limit: 50, offset },
            }),
            { signal },
          ),
        ),
      catch: () => new PlaylistsFailure({ operation: "sync" }),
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
