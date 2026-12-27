import { Effect, Layer } from "effect";
import { HttpClient, HttpClientResponse, UrlParams } from "effect/http";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { expect, it } from "vitest";
import { collectionScopes, controlScopes } from "../../../packages/spotify-api/token-store";
import { spotifyTargetFromUrl } from "../shared/owner-player";
import { ownerPlayer } from "./owner-player";

const issuer = "https://example.cloudflareaccess.com";
const audience = "a".repeat(64);
const now = Date.now();

async function makeAuth() {
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const jwk = await exportJWK(publicKey);
  const keys = createLocalJWKSet({ keys: [{ ...jwk, kid: "test", alg: "RS256", use: "sig" }] });
  const token = await new SignJWT({ email: "owner@example.com" })
    .setProtectedHeader({ alg: "RS256", kid: "test" })
    .setIssuer(issuer)
    .setAudience(audience)
    .setSubject("owner-sub")
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(privateKey);
  return { keys, token };
}

function storeWithScope(scope: string) {
  const entries = new Map<string, string>([
    [
      "grant",
      JSON.stringify({
        clientId: "cid",
        access: "tok",
        refresh: "ref",
        expires: now + 3_600_000,
        scope,
        accountId: "owner",
      }),
    ],
  ]);
  return {
    get: async (key: string) => entries.get(key) ?? null,
    put: async (key: string, value: string) => {
      entries.set(key, value);
    },
  };
}

it("requires Access JWT on GET and CSRF headers on POST, and reports reconsent when scope is missing", async () => {
  const { keys, token } = await makeAuth();
  const env = {
    CURRENT: storeWithScope(collectionScopes),
    OWNER_ACCESS_ISSUER: issuer,
    OWNER_ACCESS_AUDIENCE: audience,
  };
  const unauth = await ownerPlayer(
    new Request("https://music.guidefari.com/api/owner/player"),
    env,
    now,
    {
      keys,
    },
  );
  expect(unauth.status).toBe(401);

  const authed = await ownerPlayer(
    new Request("https://music.guidefari.com/api/owner/player", {
      headers: { "Cf-Access-Jwt-Assertion": token },
    }),
    env,
    now,
    { keys },
  );
  expect(authed.status).toBe(200);
  expect(await authed.json()).toEqual({
    controlReady: false,
    isPlaying: false,
    deviceId: null,
    devices: [],
  });

  const missingCsrf = await ownerPlayer(
    new Request("https://music.guidefari.com/api/owner/player/pause", {
      method: "POST",
      headers: { "Cf-Access-Jwt-Assertion": token },
    }),
    env,
    now,
    { keys },
  );
  expect(missingCsrf.status).toBe(403);

  const needsReconsent = await ownerPlayer(
    new Request("https://music.guidefari.com/api/owner/player/pause", {
      method: "POST",
      headers: {
        "Cf-Access-Jwt-Assertion": token,
        Origin: "https://music.guidefari.com",
        "X-Owner-Control": "1",
      },
      body: "{}",
    }),
    env,
    now,
    { keys },
  );
  expect(needsReconsent.status).toBe(409);
  expect(await needsReconsent.json()).toEqual({ ok: false, error: "reconsent_required" });
});

it("reads live devices and dispatches play/pause actions when control scope is granted", async () => {
  const { keys, token } = await makeAuth();
  const calls: Array<{ method: string; url: string; query: string }> = [];
  const httpClientLayer = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) => {
      calls.push({
        method: request.method,
        url: request.url,
        query: UrlParams.toString(request.urlParams),
      });
      if (request.url.endsWith("/me/player/devices")) {
        return Effect.succeed(
          HttpClientResponse.fromWeb(
            request,
            Response.json({
              devices: [
                {
                  id: "dev-1",
                  is_active: true,
                  is_private_session: false,
                  is_restricted: false,
                  name: "MacBook Pro",
                  type: "Computer",
                  volume_percent: 65,
                },
              ],
            }),
          ),
        );
      }
      if (request.url.endsWith("/me/player")) {
        return Effect.succeed(
          HttpClientResponse.fromWeb(
            request,
            Response.json({
              is_playing: true,
              timestamp: now,
              progress_ms: 10_000,
              shuffle_state: false,
              repeat_state: "off",
              currently_playing_type: "track",
              device: {
                id: "dev-1",
                is_active: true,
                is_private_session: false,
                is_restricted: false,
                name: "MacBook Pro",
                type: "Computer",
                volume_percent: 65,
              },
              item: null,
              context: null,
              actions: { disallows: {} },
            }),
          ),
        );
      }
      return Effect.succeed(
        HttpClientResponse.fromWeb(request, new Response(null, { status: 204 })),
      );
    }),
  );

  const env = {
    CURRENT: storeWithScope(controlScopes),
    OWNER_ACCESS_ISSUER: issuer,
    OWNER_ACCESS_AUDIENCE: audience,
  };
  const state = await ownerPlayer(
    new Request("https://music.guidefari.com/api/owner/player", {
      headers: { "Cf-Access-Jwt-Assertion": token },
    }),
    env,
    now,
    { keys, httpClientLayer },
  );
  expect(state.status).toBe(200);
  expect(await state.json()).toEqual({
    controlReady: true,
    isPlaying: true,
    deviceId: "dev-1",
    devices: [
      { id: "dev-1", name: "MacBook Pro", type: "Computer", isActive: true, volumePercent: 65 },
    ],
  });

  const play = await ownerPlayer(
    new Request("https://music.guidefari.com/api/owner/player/play", {
      method: "POST",
      headers: {
        "Cf-Access-Jwt-Assertion": token,
        Origin: "https://music.guidefari.com",
        "X-Owner-Control": "1",
      },
      body: JSON.stringify({
        contextUri: `spotify:album:${"1".repeat(22)}`,
        deviceId: "dev-1",
      }),
    }),
    env,
    now,
    { keys, httpClientLayer },
  );
  expect(play.status).toBe(200);
  expect(await play.json()).toEqual({ ok: true });
  expect(
    calls.some(
      (c) =>
        c.method === "PUT" &&
        c.url.includes("/me/player/play") &&
        c.query.includes("device_id=dev-1"),
    ),
  ).toBe(true);
});

it("queues every track of an album in order and rejects other contexts", async () => {
  const { keys, token } = await makeAuth();
  const queued: Array<string> = [];
  const tracks = ["1", "2"].map((n) => `spotify:track:${n.repeat(22)}`);
  const httpClientLayer = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) => {
      if (request.url.endsWith("/tracks")) {
        const items = tracks.map((uri, index) => ({
          artists: [],
          available_markets: [],
          disc_number: 1,
          duration_ms: 1000,
          explicit: false,
          external_urls: {},
          href: "https://api.spotify.com/v1/tracks/x",
          id: uri.slice(-22),
          name: `Track ${index}`,
          preview_url: null,
          track_number: index + 1,
          type: "track",
          uri,
          is_local: false,
        }));
        return Effect.succeed(
          HttpClientResponse.fromWeb(
            request,
            Response.json({
              href: request.url,
              items,
              limit: 50,
              next: null,
              offset: 0,
              previous: null,
              total: 2,
            }),
          ),
        );
      }
      queued.push(UrlParams.toString(request.urlParams));
      return Effect.succeed(
        HttpClientResponse.fromWeb(request, new Response(null, { status: 204 })),
      );
    }),
  );
  const env = {
    CURRENT: storeWithScope(controlScopes),
    OWNER_ACCESS_ISSUER: issuer,
    OWNER_ACCESS_AUDIENCE: audience,
  };
  const queue = (contextUri: string) =>
    ownerPlayer(
      new Request("https://music.guidefari.com/api/owner/player/queue", {
        method: "POST",
        headers: {
          "Cf-Access-Jwt-Assertion": token,
          Origin: "https://music.guidefari.com",
          "X-Owner-Control": "1",
        },
        body: JSON.stringify({ contextUri }),
      }),
      env,
      now,
      { keys, httpClientLayer },
    );

  const album = await queue(`spotify:album:${"3".repeat(22)}`);
  expect(await album.json()).toEqual({ ok: true, queued: 2 });
  expect(queued.map((query) => new URLSearchParams(query).get("uri"))).toEqual(tracks);
  expect((await queue(`spotify:playlist:${"3".repeat(22)}`)).status).toBe(400);
});

it("extracts Spotify track and context URIs from open.spotify.com links", () => {
  const id = "A".repeat(22);
  expect(spotifyTargetFromUrl(`https://open.spotify.com/track/${id}`)).toEqual({
    uri: `spotify:track:${id}`,
  });
  expect(spotifyTargetFromUrl(`https://open.spotify.com/album/${id}`)).toEqual({
    contextUri: `spotify:album:${id}`,
  });
  expect(spotifyTargetFromUrl("https://music.apple.com/za/song/123")).toBeNull();
});
