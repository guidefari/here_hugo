import { makeSpotifyLayer, SpotifyAuth, SpotifyRequest } from "@spotify-effect/core";
import { Effect, Schema } from "effect";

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
  clientId: string,
  redirectUri: string,
  code: string,
  codeVerifier: string,
) {
  return Effect.gen(function* () {
    const auth = yield* SpotifyAuth;
    return yield* auth.getRefreshableUserTokensWithPkce({ clientId, code, codeVerifier });
  }).pipe(
    Effect.provide(makeSpotifyLayer({ clientId, redirectUri, retry: { maxRetries: 0 } })),
    Effect.timeout("8 seconds"),
    Effect.runPromise,
  );
}

export function nowPlaying(accessToken: string) {
  return Effect.gen(function* () {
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
  }).pipe(
    Effect.provide(makeSpotifyLayer({ retry: { maxRetries: 0 } }, { accessToken })),
    Effect.timeout("8 seconds"),
    Effect.runPromise,
  );
}

export function recentPlays(accessToken: string) {
  return Effect.gen(function* () {
    const client = yield* SpotifyRequest;
    const { items } = yield* client.getJsonWithSchema("/me/player/recently-played", Recent, {
      query: { limit: 50 },
    });
    return items.map(({ played_at, track }) => ({
      playedAt: new Date(played_at).toISOString(),
      uri: track.uri,
      ...describeTrack(track),
    }));
  }).pipe(
    Effect.provide(makeSpotifyLayer({ retry: { maxRetries: 0 } }, { accessToken })),
    Effect.timeout("10 seconds"),
    Effect.runPromise,
  );
}
