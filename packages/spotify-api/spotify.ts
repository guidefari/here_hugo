import {
  makeSpotifyLayer,
  SpotifyAuth,
  SpotifyRequest,
  SpotifySession,
} from "@planetaryescape/opensound";
import type { SpotifyLayerOptions } from "@planetaryescape/opensound";
import { Effect, Schema } from "effect";
import {
  collectionScopes,
  controlScopes,
  grantStore,
  playbackScope,
  sameScopes,
} from "./token-store";
import type { ObservedTrack } from "./comma-artists";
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

type TrackObserver = (track: ObservedTrack) => void;

function describeTrack(track: typeof Track.Type, onTrack?: TrackObserver) {
  const artists = track.artists.map((artist) => artist.name);
  const artist = artists.join(", ");
  onTrack?.({ uri: track.uri, artist, album: track.album.name, artists });
  return {
    title: track.name,
    artist,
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
  authorization?: { readonly scope: string; readonly accountId: string },
  options: Pick<SpotifyLayerOptions, "httpClientLayer"> = {},
) {
  return Effect.gen(function* () {
    const auth = yield* SpotifyAuth;
    const tokens = yield* auth.getRefreshableUserTokensWithPkce({ clientId, code, codeVerifier });
    if (
      !sameScopes(tokens.scope ?? "", authorization?.scope ?? playbackScope) ||
      !tokens.access_token ||
      !tokens.refresh_token ||
      tokens.expires_in <= 0
    ) {
      return yield* Effect.fail(new Error("Invalid playback grant"));
    }
    const session = yield* SpotifySession;
    yield* session.setAccessToken(tokens.access_token);
    yield* playback();
    if (authorization) {
      const client = yield* SpotifyRequest;
      const account = yield* client.getJsonWithSchema("/me", Schema.Struct({ id: Schema.String }));
      if (
        account.id !== authorization.accountId ||
        (!sameScopes(authorization.scope, collectionScopes) &&
          !sameScopes(authorization.scope, controlScopes))
      ) {
        return yield* Effect.fail(new Error("Spotify account or scope mismatch"));
      }
      yield* client.getJsonWithSchema("/me/player/recently-played", Recent, {
        query: { limit: 1 },
      });
      yield* client.getJsonWithSchema(
        "/me/tracks",
        Schema.Struct({ total: Schema.Int, items: Schema.Array(Schema.Unknown) }),
        { query: { limit: 1 } },
      );
    }
    yield* session.setRefreshableUserTokens(tokens);
  }).pipe(
    Effect.provide(
      makeSpotifyLayer({
        ...options,
        clientId,
        redirectUri,
        tokenStoreLayer: grantStore(store, clientId, undefined, authorization),
        retry: { maxRetries: 0 },
      }),
    ),
    Effect.timeout("16 seconds"),
    Effect.runPromise,
  );
}

function playback(onTrack?: TrackObserver) {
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
    return {
      state: state.is_playing ? "playing" : "paused",
      track: describeTrack(item, onTrack),
    };
  });
}

export function nowPlaying(session: string | SpotifyLayerOptions, onTrack?: TrackObserver) {
  const options = typeof session === "string" ? {} : session;
  const credentials = typeof session === "string" ? { accessToken: session } : {};
  return playback(onTrack).pipe(
    Effect.provide(makeSpotifyLayer({ ...options, retry: { maxRetries: 0 } }, credentials)),
    Effect.timeout(typeof session === "string" ? "8 seconds" : "16 seconds"),
    Effect.runPromise,
  );
}

export function recentPlays(
  session: string | SpotifyLayerOptions,
  after?: number,
  options: { readonly signal?: AbortSignal; readonly onTrack?: TrackObserver } = {},
) {
  const settings = typeof session === "string" ? {} : session;
  const credentials = typeof session === "string" ? { accessToken: session } : {};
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
            ...describeTrack(track, options.onTrack),
          })),
        };
      }).pipe(
        Effect.provide(
          makeSpotifyLayer(
            {
              ...settings,
              retry: settings.retry ?? { maxRetries: 2, baseDelayMs: 400, maxDelayMs: 3000 },
            },
            credentials,
          ),
        ),
        Effect.timeout("10 seconds"),
        (effect) => Effect.runPromise(effect, options),
      ),
    after,
  );
}
