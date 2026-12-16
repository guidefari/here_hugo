import { SpotifyStorageError, SpotifyTokenStore } from "@planetaryescape/opensound";
import { Effect, Layer, Option, Schema } from "effect";

export interface Store {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl: number }): Promise<void>;
  delete?(key: string): Promise<void>;
}

export const playbackScope = "user-read-playback-state";
const Grant = Schema.Struct({
  clientId: Schema.NonEmptyString,
  refresh: Schema.NonEmptyString,
  access: Schema.NonEmptyString,
  expires: Schema.Number,
});
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Grant));

export function grantStore(store: Store, clientId: string, grant?: typeof Grant.Type) {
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
          if (tokens.scope !== undefined && tokens.scope !== playbackScope) {
            throw new Error("Unexpected scope");
          }
          await store.put(
            "grant",
            JSON.stringify({
              clientId,
              access: tokens.accessToken,
              refresh: tokens.refreshToken,
              expires: tokens.accessTokenExpiresAt,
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
  return { clientId, tokenStoreLayer: grantStore(store, clientId, grant.value) };
}
