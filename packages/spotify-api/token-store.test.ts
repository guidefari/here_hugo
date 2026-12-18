import { expect, it } from "vitest";
import { Effect } from "effect";
import { SpotifyTokenStore } from "@planetaryescape/opensound";
import {
  collectionScopes,
  grantStore,
  historySession,
  playbackScope,
  playbackSession,
} from "./token-store";

it("preserves the existing playback grant until explicitly authorized for history", async () => {
  const original = { clientId: "app", access: "access", refresh: "refresh", expires: 1000 };
  const entries = new Map([["grant", JSON.stringify(original)]]);
  const store = {
    get: async (key: string) => entries.get(key) ?? null,
    put: async (key: string, value: string) => {
      entries.set(key, value);
    },
  };
  expect(await historySession(store)).toBeNull();
  await expect(
    SpotifyTokenStore.use((s) =>
      s.save({
        accessToken: "new",
        refreshToken: "new-refresh",
        accessTokenExpiresAt: 2000,
        scope: collectionScopes,
      }),
    ).pipe(Effect.provide(grantStore(store, "app", original)), Effect.runPromise),
  ).rejects.toThrow();
  expect(entries.get("grant")).toBe(JSON.stringify(original));
  await SpotifyTokenStore.use((s) =>
    s.save({
      accessToken: "new",
      refreshToken: "new-refresh",
      accessTokenExpiresAt: 2000,
      scope: collectionScopes.split(" ").reverse().join(" "),
    }),
  ).pipe(
    Effect.provide(
      grantStore(store, "app", undefined, { scope: collectionScopes, accountId: "owner" }),
    ),
    Effect.runPromise,
  );
  expect((await historySession(store))?.accountId).toBe("owner");
  const session = await playbackSession(store);
  await expect(
    SpotifyTokenStore.use((s) =>
      s.save({
        accessToken: "downgraded",
        refreshToken: "bad",
        accessTokenExpiresAt: 3000,
        scope: playbackScope,
      }),
    ).pipe(Effect.provide(session.tokenStoreLayer), Effect.runPromise),
  ).rejects.toThrow();
  expect((await historySession(store))?.accountId).toBe("owner");
});
