import { expect, it } from "vitest";
import { Effect, Layer } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import { nowPlaying } from "../../../packages/spotify-api/spotify";
import worker from "./index";
import { poll } from "./poll";
import { musicJob } from "@here/telemetry/music";
import source from "../src/playlist-catalog.json";

it.each(["archive", "saved"])("routes %s reads through HISTORY only", async (path) => {
  const url = `https://music.guidefari.com/api/listening/${path}`;
  const env = {
    ASSETS: { fetch: async () => new Response("public") },
    CURRENT: { get: async () => null, put: async () => undefined },
  };
  const response = await worker.fetch(new Request(url), env);
  expect(response.status).toBe(503);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  const write = await worker.fetch(new Request(url, { method: "POST" }), env);
  expect(write.status).toBe(405);
  expect(write.headers.get("Allow")).toBe("GET");
});

it.each(["listener/session", "listener/reminders", "auth/gbfm/callback"])(
  "keeps %s private when the integration has no bindings",
  async (path) => {
    const response = await worker.fetch(new Request(`https://music.guidefari.com/api/${path}`), {
      ASSETS: { fetch: async () => new Response("public") },
      CURRENT: {
        get: async () => {
          throw new Error("Unexpected public read");
        },
        put: async () => {
          throw new Error("Unexpected public write");
        },
      },
    });
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ kind: "unavailable" });
  },
);

it("serves bounded public catalogue pages without owner controls or hidden entries", async () => {
  const hidden = source.playlists[0]?.id;
  if (!hidden) {
    throw new Error("Catalogue fixture is empty");
  }
  const env = {
    ASSETS: { fetch: async () => new Response() },
    CURRENT: {
      get: async (key: string) =>
        key === "catalogue:public" ? JSON.stringify({ ...source, hidden: [hidden] }) : null,
      put: async () => {
        throw new Error("No public writes");
      },
    },
  };
  const response = await worker.fetch(
    new Request("https://example.com/api/playlists?limit=1"),
    env,
  );
  expect(response.status).toBe(200);
  const page: unknown = await response.json();
  expect(page).toMatchObject({ total: 524, editable: false, dirty: false });
  expect(page).not.toHaveProperty("hidden");
  expect(page).not.toHaveProperty("token");
  expect(JSON.stringify(page)).not.toContain(hidden);
  expect(
    (
      await worker.fetch(
        new Request("https://example.com/api/playlists/visibility", { method: "POST" }),
        env,
      )
    ).status,
  ).toBe(403);
  expect(
    (await worker.fetch(new Request("https://example.com/api/playlists?limit=999"), env)).status,
  ).toBe(400);
});

it.each(["user-read-playback-state", "user-library-read"])(
  "checks grant scope and restores OpenSound sessions across scheduled polls: %s",
  async (scope) => {
    const original = { clientId: "test", access: "stale", refresh: "first", expires: 0 };
    const entries = new Map([["grant", JSON.stringify(original)]]);
    const store = {
      get: async (key: string) => entries.get(key) ?? null,
      put: async (key: string, value: string) => {
        entries.set(key, value);
      },
    };
    const requests: Array<string> = [];
    const httpClientLayer = Layer.succeed(
      HttpClient.HttpClient,
      HttpClient.make((request) => {
        requests.push(request.url);
        if (request.url === "https://accounts.spotify.com/api/token") {
          return Effect.succeed(
            HttpClientResponse.fromWeb(
              request,
              Response.json({
                access_token: "next",
                refresh_token: "second",
                token_type: "Bearer",
                expires_in: 3600,
                scope,
              }),
            ),
          );
        }
        expect(request.headers.authorization).toBe("Bearer next");
        return Effect.succeed(
          HttpClientResponse.fromWeb(request, new Response(null, { status: 204 })),
        );
      }),
    );
    const run = () =>
      poll(store, (session) => {
        if (typeof session === "string") {
          throw new Error("Expected a stored session");
        }
        return nowPlaying({ ...session, httpClientLayer });
      });
    if (scope !== "user-read-playback-state") {
      await expect(run()).rejects.toThrow("Spotify playback unavailable");
      expect(entries.get("grant")).toBe(JSON.stringify(original));
      expect(requests).toHaveLength(1);
      return;
    }
    await run();
    expect(JSON.parse(entries.get("grant") ?? "null")).toMatchObject({
      clientId: "test",
      access: "next",
      refresh: "second",
    });
    await run();
    expect(requests).toEqual([
      "https://accounts.spotify.com/api/token",
      "https://api.spotify.com/v1/me/player",
      "https://api.spotify.com/v1/me/player",
    ]);
  },
);

it("rejects unsolicited callbacks without replacing a grant or exporting callback parameters", async () => {
  const env = {
    ASSETS: { fetch: async () => new Response() },
    CURRENT: {
      get: async () => null,
      put: async () => {
        throw new Error("Unexpected write");
      },
    },
  };
  const url =
    "https://spotify.guidefari.com/api/auth/spotify/callback?code=private&state=" + "b".repeat(64);
  const response = await worker.fetch(new Request(url), env);
  expect(response.status).toBe(403);
  expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
  expect(await response.text()).not.toContain("private");
});

it("reports failed playback without sending credentials or provider errors", async () => {
  const bodies: Array<string> = [];
  const job = musicJob("spotify.poll", "grant", async (_, options) => {
    bodies.push(String(options.body));
    return new Response(null, { status: 429 });
  });
  const store = {
    get: async () =>
      JSON.stringify({
        access: "sensitive-value",
        refresh: "sensitive-refresh",
        expires: Date.now() + 300_000,
        clientId: "test",
      }),
    put: async () => {},
  };
  await expect(
    poll(
      store,
      async () => {
        throw new Error("sensitive-artist");
      },
      job,
    ),
  ).rejects.toThrow("Spotify playback unavailable");
  expect(await job.finish(false)).toBe(false);
  expect(bodies.join("")).not.toContain("sensitive");
  expect(bodies.join("")).toContain("spotify.poll failed at playback");
  expect(bodies.join("")).toContain("spotify.operations");
  expect(bodies.join("")).toContain("spotify.duration");
  expect(bodies.join("")).not.toContain("check_in");
});

it("keeps the archive private and publishes only short-lived track details", async () => {
  const key = crypto.randomUUID();
  const entries = new Map<string, string>();
  const env = {
    PUBLISH_KEY: key,
    ASSETS: { fetch: async () => new Response("app") },
    CURRENT: {
      get: async (name: string) => entries.get(name) ?? null,
      put: async (name: string, value: string, options: { expirationTtl: number }) => {
        expect(options.expirationTtl).toBe(90);
        entries.set(name, value);
      },
    },
  };
  const url = "https://example.com/api/now-playing";
  const read = async () => (await worker.fetch(new Request(url), env)).text();
  const track = { title: "Song", artist: "Artist", album: "Album", url: null, artwork: null };
  const publish = (state: string, secret: string) =>
    worker.fetch(
      new Request(url, {
        method: "PUT",
        headers: { Authorization: `Bearer ${secret}` },
        body: JSON.stringify({
          state,
          track: { ...track, privateField: "hidden" },
          country: "hidden",
        }),
      }),
      env,
    );
  expect((await worker.fetch(new Request("https://example.com/api/archive"), env)).status).toBe(
    403,
  );
  for (const path of ["/api/history", "/api/history/status", "/api/history/plays"]) {
    expect((await worker.fetch(new Request(`https://example.com${path}`), env)).status).toBe(403);
  }
  expect((await publish("playing", "wrong")).status).toBe(403);
  expect(entries.size).toBe(0);
  expect((await publish("playing", key)).status).toBe(204);
  expect(await read()).toBe(JSON.stringify({ state: "playing", track }));
  await publish("paused", key);
  expect(await read()).toBe(JSON.stringify({ state: "idle", track: null }));
});

it("never returns a stale scheduled observation or the Spotify grant", async () => {
  const entries = new Map([
    [
      "grant",
      JSON.stringify({
        clientId: "test",
        access: "private",
        refresh: "private",
        expires: Date.now() + 3_600_000,
      }),
    ],
  ]);
  const CURRENT = {
    get: async (key: string) => entries.get(key) ?? null,
    put: async (key: string, value: string) => {
      entries.set(key, value);
    },
  };
  const env = { CURRENT, ASSETS: { fetch: async () => new Response("app") } };
  const read = () => worker.fetch(new Request("https://example.com/api/now-playing"), env);
  const track = {
    title: "Tune",
    album: "LP",
    artist: "Artist",
    url: null,
    artwork: "https://i.scdn.co/image/example",
  };
  await poll(CURRENT, async () => ({ state: "playing", track }));
  expect(await (await read()).json()).toEqual({ service: "Spotify", state: "playing", track });
  entries.set(
    "playback",
    JSON.stringify({ state: "playing", track, observed: Date.now() - 91_000 }),
  );
  expect(await (await read()).json()).toEqual({ state: "idle", track: null });
  await poll(CURRENT, async () => ({ state: "paused", track }));
  expect(await (await read()).json()).toEqual({ state: "idle", track: null });
});
