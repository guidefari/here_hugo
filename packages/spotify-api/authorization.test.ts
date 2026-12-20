import { expect, it } from "vitest";
import { Effect, Layer } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import { exchangePlaybackCode } from "./spotify";
import { collectionScopes, historySession } from "./token-store";

it.each(["owner", "other-account"])(
  "keeps the existing connection until consent and account identity are verified: %s",
  async (accountId) => {
    const original = JSON.stringify({
      clientId: "app",
      access: "previous",
      refresh: "previous-refresh",
      expires: 0,
    });
    const entries = new Map([["grant", original]]);
    const store = {
      get: async (key: string) => entries.get(key) ?? null,
      put: async (key: string, value: string) => {
        entries.set(key, value);
      },
    };
    const httpClientLayer = Layer.succeed(
      HttpClient.HttpClient,
      HttpClient.make((request) => {
        let response = new Response(null, { status: 204 });
        if (request.url === "https://accounts.spotify.com/api/token") {
          response = Response.json({
            access_token: "new",
            refresh_token: "refresh-new",
            token_type: "Bearer",
            expires_in: 3600,
            scope: collectionScopes,
          });
        } else if (request.url.endsWith("/me")) {
          response = Response.json({ id: accountId });
        } else if (request.url.endsWith("/me/tracks")) {
          response = Response.json({ items: [], total: 0 });
        } else if (request.url.endsWith("/me/player/recently-played")) {
          response = Response.json({ items: [], next: null });
        }
        return Effect.succeed(HttpClientResponse.fromWeb(request, response));
      }),
    );
    const exchange = exchangePlaybackCode(
      store,
      "app",
      "https://spotify.guidefari.com/api/auth/spotify/callback",
      "private-code",
      "private-verifier",
      { scope: collectionScopes, accountId: "owner" },
      { httpClientLayer },
    );
    if (accountId === "owner") {
      await exchange;
      expect((await historySession(store))?.accountId).toBe("owner");
    } else {
      await expect(exchange).rejects.toThrow();
      expect(entries.get("grant")).toBe(original);
    }
  },
);
