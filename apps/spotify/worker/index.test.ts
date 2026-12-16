import { expect, it } from "vitest";
import worker from "./index";
import { poll } from "./poll";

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
