import {
  makeSpotifyLayer,
  SpotifyAuth,
  SpotifyRequest,
  SpotifySession,
} from "@planetaryescape/opensound";
import type { SpotifyLayerOptions } from "@planetaryescape/opensound";
import { Effect, Schema } from "effect";
import { grantStore, playbackScope } from "./token-store";
import { collectRecent } from "./recent-history";
import type { Store } from "./token-store";

const Track = Schema.Struct({
  uri: Schema.String,
  name: Schema.String,
  artists: Schema.Array(Schema.Struct({ name: Schema.String })),
  album: Schema.Struct({
    name: Schema.String,
    images: Schema.Array(Schema.Struct({ url: Schema.String })),
  }),
  external_urls: Schema.Struct({ spotify: Schema.optional(Schema.String) }),
});

const Playback = Schema.NullOr(
  Schema.Struct({
    device: Schema.Struct({ is_private_session: Schema.Boolean }),
    is_playing: Schema.Boolean,
    currently_playing_type: Schema.String,
    item: Schema.Unknown,
  }),
);

const Recent = Schema.Struct({
  next: Schema.optionalKey(Schema.NullOr(Schema.String)),
  items: Schema.Array(Schema.Struct({ played_at: Schema.String, track: Track })),
});

function describeTrack(track: typeof Track.Type) {
  return {
    title: track.name,
    artist: track.artists.map((artist) => artist.name).join(", "),
    album: track.album.name,
    url: track.external_urls.spotify ?? null,
    artwork: track.album.images[0]?.url ?? null,
  };
}

export function exchangePlaybackCode(
  store: Store,
  clientId: string,
  redirectUri: string,
  code: string,
  codeVerifier: string,
) {
  return Effect.gen(function* () {
    const auth = yield* SpotifyAuth;
    const tokens = yield* auth.getRefreshableUserTokensWithPkce({ clientId, code, codeVerifier });
    if (
      tokens.scope !== playbackScope ||
      !tokens.access_token ||
      !tokens.refresh_token ||
      tokens.expires_in <= 0
    ) {
      return yield* Effect.fail(new Error("Invalid playback grant"));
    }
    const session = yield* SpotifySession;
    yield* session.setAccessToken(tokens.access_token);
    yield* playback;
    yield* session.setRefreshableUserTokens(tokens);
  }).pipe(
    Effect.provide(
      makeSpotifyLayer({
        clientId,
        redirectUri,
        tokenStoreLayer: grantStore(store, clientId),
        retry: { maxRetries: 0 },
      }),
    ),
    Effect.timeout("16 seconds"),
    Effect.runPromise,
  );
}

const playback = Effect.gen(function* () {
  const client = yield* SpotifyRequest;
  const state = yield* client.getJsonWithSchema("/me/player", Playback);
  if (
    !state ||
    state.device.is_private_session ||
    state.currently_playing_type !== "track" ||
    !state.item
  ) {
    return { state: "idle", track: null };
  }
  const item = yield* Schema.decodeUnknownEffect(Track)(state.item);
  return { state: state.is_playing ? "playing" : "paused", track: describeTrack(item) };
});

export function nowPlaying(session: string | SpotifyLayerOptions) {
  const options = typeof session === "string" ? {} : session;
  const credentials = typeof session === "string" ? { accessToken: session } : {};
  return playback.pipe(
    Effect.provide(makeSpotifyLayer({ ...options, retry: { maxRetries: 0 } }, credentials)),
    Effect.timeout(typeof session === "string" ? "8 seconds" : "16 seconds"),
    Effect.runPromise,
  );
}

export function recentPlays(accessToken: string, after?: number) {
  return collectRecent(
    (cursor) =>
      Effect.gen(function* () {
        const client = yield* SpotifyRequest;
        const { items, next } = yield* client.getJsonWithSchema(
          "/me/player/recently-played",
          Recent,
          {
            query: { limit: 50, ...cursor },
          },
        );
        return {
          next: next ?? null,
          items: items.map(({ played_at, track }) => ({
            playedAt: new Date(played_at).toISOString(),
            uri: track.uri,
            ...describeTrack(track),
          })),
        };
      }).pipe(
        Effect.provide(
          makeSpotifyLayer(
            { retry: { maxRetries: 2, baseDelayMs: 400, maxDelayMs: 3000 } },
            { accessToken },
          ),
        ),
        Effect.timeout("10 seconds"),
        Effect.runPromise,
      ),
    after,
  );
}
