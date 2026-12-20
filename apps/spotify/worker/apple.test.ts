import { Effect, Schema } from "effect";
import { NowPlaying } from "../src/data";
import { expect, it } from "vitest";
import { collectApple, visibleApple, recentAppleTrack } from "./apple";
import worker from "./index";
import { visibleListening } from "../../../packages/spotify-api/listening";

const now = Date.parse("2026-12-20T00:00:00Z");
function fixture(days: number) {
  const entries = new Map<string, string>();
  const store = {
    get: async (key: string) => entries.get(key) ?? null,
    put: async (key: string, value: string) => {
      entries.set(key, value);
    },
  };
  entries.set(
    "apple:grant",
    JSON.stringify({
      user: "private-user",
      developer: "private-developer",
      expiry: now / 1000 + days * 86_400,
    }),
  );
  return { entries, store };
}
const song = {
  id: "123",
  type: "songs",
  attributes: {
    url: "https://music.apple.com/za/album/test/100?i=123&secret=private",
    name: "One",
    artistName: "Artist",
    albumName: "Album",
    artwork: { url: "https://is1-ssl.mzstatic.com/image/thumb/a/{w}x{h}bb.jpg" },
  },
};
it("shows a changed Apple head briefly without exposing hidden tracks or overriding live playback", async () => {
  const { store, entries } = fixture(100);
  const start = Date.now() - 120_000;
  const collect = (time: number, ids: ReadonlyArray<string>) =>
    collectApple(store, time, async () =>
      Response.json({ data: ids.map((id) => ({ ...song, id })) }),
    );
  await collect(start, ["123", "124"]);
  expect(await recentAppleTrack(store, visibleListening, start)).toBeNull();
  await collect(start + 60_000, ["125", "123", "124"]);
  await collect(start + 120_000, ["125", "123", "124"]);
  const env = { CURRENT: store, ASSETS: { fetch: async () => new Response() } };
  const read = async (query: string) => {
    const response = await worker.fetch(
      new Request(`https://music.guidefari.com/api/now-playing${query}`),
      env,
    );
    return Schema.decodeUnknownSync(NowPlaying)(await response.json());
  };
  expect(await read("")).toEqual({ state: "idle", track: null });
  expect(await read("?recent=apple")).toMatchObject({
    state: "idle",
    track: null,
    recentApple: { url: "https://music.apple.com/za/song/125" },
  });
  expect(
    await recentAppleTrack(
      store,
      { ...visibleListening, tracks: ["apple:song:125"] },
      start + 120_000,
    ),
  ).toBeNull();
  expect(await recentAppleTrack(store, visibleListening, start + 360_000)).toBeNull();
  entries.set(
    "playback",
    JSON.stringify({
      observed: Date.now(),
      state: "playing",
      service: "Spotify",
      track: { title: "Live", artist: "Artist", album: "Album", artwork: null, url: null },
    }),
  );
  expect(await read("?recent=apple")).not.toHaveProperty("recentApple");
  await collect(start + 600_000, ["126", "125"]);
  expect(await recentAppleTrack(store, visibleListening, start + 600_000)).toBeNull();
});
it("keeps Apple's order and repeats without inventing timestamps or exposing private fields", async () => {
  const { store, entries } = fixture(100);
  expect(
    await collectApple(store, now, async (url, init) => {
      expect(url).toBe(
        "https://api.music.apple.com/v1/me/recent/played/tracks?types=songs&limit=30",
      );
      expect(init.redirect).toBe("manual");
      expect(new Headers(init.headers).get("music-user-token")).toBe("private-user");
      return Response.json({
        data: [song, { ...song, id: "i.private", type: "library-songs" }, song],
      });
    }),
  ).toBe("ok");
  const read = (tracks: Array<string>) =>
    Effect.runPromise(visibleApple(store, { ...visibleListening, tracks }));
  const view = await read([]);
  expect(view?.songs).toHaveLength(2);
  expect(view?.songs[0]?.url).toBe("https://music.apple.com/za/song/123");
  expect(view?.songs[0]?.artwork).toContain("240x240");
  expect(view?.songs[0]).not.toHaveProperty("playedAt");
  expect(entries.get("apple:recent")).not.toContain("private");
  expect((await read(["apple:song:123"]))?.songs).toEqual([]);
});
it("avoids requests without a grant, warns before expiry and preserves the snapshot on failure", async () => {
  const { store, entries } = fixture(10);
  expect(await collectApple(store, now, async () => Response.json({ data: [song] }))).toBe("renew");
  const saved = entries.get("apple:recent");
  expect(await collectApple(store, now, async () => new Response(null, { status: 403 }))).toBe(
    "consent-required",
  );
  expect(await collectApple(store, now, async () => Response.json({ data: "bad" }))).toBe(
    "provider",
  );
  expect(entries.get("apple:recent")).toBe(saved);
  entries.delete("apple:grant");
  expect(
    await collectApple(store, now, async () => {
      throw Error("unexpected request");
    }),
  ).toBe("disabled");
});
