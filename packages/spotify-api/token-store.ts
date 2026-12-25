import { SpotifyStorageError, SpotifyTokenStore } from "@planetaryescape/opensound";
import { Effect, Layer, Option, Schema } from "effect";

export interface Store {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl: number }): Promise<void>;
  delete?(key: string): Promise<void>;
}

export const playbackScope = "user-read-playback-state";
export const historyScope = "user-read-recently-played";
export const modifyPlaybackScope = "user-modify-playback-state";
const recentScopes = `${playbackScope} ${historyScope}`;
export const collectionScopes = `${recentScopes} user-library-read`;
export const controlScopes = `${collectionScopes} ${modifyPlaybackScope}`;
export const playlistScope = "playlist-read-private";
const withoutPlaylists = (scope: string) =>
  scope
    .split(/\s+/)
    .filter((part) => part !== playlistScope)
    .join(" ");
export const includesPlaylists = (scope: string) => scope.split(/\s+/).includes(playlistScope);
export const includesCollection = (scope: string) =>
  sameScopes(withoutPlaylists(scope), collectionScopes) ||
  sameScopes(withoutPlaylists(scope), controlScopes);
export const includesControl = (scope: string) =>
  sameScopes(withoutPlaylists(scope), controlScopes);
const includesHistory = (scope: string) =>
  sameScopes(scope, recentScopes) || includesCollection(scope);
export function sameScopes(actual: string, expected: string) {
  return (
    [...new Set(actual.split(/\s+/).filter(Boolean))].sort().join(" ") ===
    [...new Set(expected.split(/\s+/).filter(Boolean))].sort().join(" ")
  );
}
const Grant = Schema.Struct({
  clientId: Schema.NonEmptyString,
  refresh: Schema.NonEmptyString,
  access: Schema.NonEmptyString,
  expires: Schema.Number,
  scope: Schema.optionalKey(Schema.String),
  accountId: Schema.optionalKey(Schema.NonEmptyString),
});
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Grant));

export function grantStore(
  store: Store,
  clientId: string,
  grant?: typeof Grant.Type,
  authorization?: { readonly scope: string; readonly accountId: string },
) {
  const scope = authorization?.scope ?? grant?.scope ?? playbackScope;
  const accountId = authorization?.accountId ?? grant?.accountId;
  return Layer.succeed(SpotifyTokenStore, {
    load: Effect.succeed(
      Option.map(Option.fromNullishOr(grant), (g) => ({
        accessToken: g.access,
        refreshToken: g.refresh,
        accessTokenExpiresAt: g.expires,
      })),
    ),
    save: (tokens) =>
      Effect.tryPromise({
        try: async () => {
          if (tokens.scope !== undefined && !sameScopes(tokens.scope, scope)) {
            throw new Error("Unexpected scope");
          }
          await store.put(
            "grant",
            JSON.stringify({
              clientId,
              access: tokens.accessToken,
              refresh: tokens.refreshToken,
              expires: tokens.accessTokenExpiresAt,
              scope,
              accountId,
            }),
          );
        },
        catch: () => new SpotifyStorageError({ operation: "save" }),
      }),
    clear: Effect.tryPromise({
      try: async () => {
        if (!store.delete) {
          throw new Error("Deletion unavailable");
        }
        await store.delete("grant");
      },
      catch: () => new SpotifyStorageError({ operation: "clear" }),
    }),
  });
}

export async function playbackSession(store: Store) {
  const grant = decode(await store.get("grant"));
  if (Option.isNone(grant)) {
    throw new Error("Spotify grant missing or invalid");
  }
  const { clientId } = grant.value;
  const scope = grant.value.scope ?? playbackScope;
  if (!sameScopes(scope, playbackScope) && !includesHistory(scope)) {
    throw new Error("Unexpected Spotify grant");
  }
  return { clientId, tokenStoreLayer: grantStore(store, clientId, grant.value) };
}

export async function historySession(store: Store) {
  const grant = decode(await store.get("grant"));
  if (
    Option.isNone(grant) ||
    !grant.value.accountId ||
    !includesHistory(grant.value.scope ?? playbackScope)
  ) {
    return null;
  }
  return {
    accountId: grant.value.accountId,
    library: includesCollection(grant.value.scope ?? ""),
    playlists: includesPlaylists(grant.value.scope ?? ""),
    session: {
      clientId: grant.value.clientId,
      tokenStoreLayer: grantStore(store, grant.value.clientId, grant.value),
    },
  };
}

export async function controlSession(store: Store) {
  const grant = decode(await store.get("grant"));
  if (Option.isNone(grant) || !includesControl(grant.value.scope ?? "")) {
    return null;
  }
  return {
    clientId: grant.value.clientId,
    tokenStoreLayer: grantStore(store, grant.value.clientId, grant.value),
  };
}
