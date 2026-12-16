import { expect, it } from "vitest";
import worker from "./index";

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
