import { expect, it } from "vitest";
import { labels } from "./record-labels";
import { spotifyEdition } from "./recording-directory";

const id = "a".repeat(22);
const album = "b".repeat(22);
const spotify = spotifyEdition(id, { title: "Track", album: "Album", artist: "Singer" });
const apple = { ...spotify, id: "apple:123", url: "https://music.apple.com/za/song/123" };
const appleAlbum = { type: "albums", attributes: { recordLabel: "Imprint" } };
function fixture() {
  const cache = new Map([
    ["grant", JSON.stringify({ access: "fixture-s" })],
    ["apple:grant", JSON.stringify({ developer: "fixture-a", user: "private" })],
  ]);
  const store = {
    get: async (k: string) => cache.get(k) ?? null,
    put: async (k: string, v: string) => {
      cache.set(k, v);
    },
  };
  return { cache, store };
}

it("keeps separate credits per provider, uses catalog credentials only and caches results", async () => {
  const { store, cache } = fixture();
  const requests: Array<Request> = [];
  const send = Object.assign(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const req = new Request(input, init);
      requests.push(req);
      const url = new URL(req.url);
      if (url.host === "api.music.apple.com") {
        return Response.json({
          data: [{ id: "123", relationships: { albums: { data: [appleAlbum] } } }],
        });
      }
      return Response.json(
        url.pathname.endsWith(id) ? { id, album: { id: album } } : { id: album, label: "Original" },
      );
    },
    { preconnect: fetch.preconnect },
  );
  expect(await labels(store, [apple, spotify], send)).toEqual(["Imprint", "Original"]);
  expect(await labels(store, [spotify, apple], send)).toEqual(["Original", "Imprint"]);
  expect(requests).toHaveLength(3);
  for (const req of requests) {
    expect(req.redirect).toBe("manual");
    expect(req.headers.has("Music-User-Token")).toBe(false);
    expect(req.headers.get("Authorization")).toBe(
      new URL(req.url).host === "api.music.apple.com" ? "Bearer fixture-a" : "Bearer fixture-s",
    );
  }
  expect(cache.get(`record-label:v1:${apple.url}`)).toBe('"Imprint"');
});

it("omits ambiguous, relinked and failed credits and bounds the request count", async () => {
  const { store } = fixture();
  let count = 0;
  const send = Object.assign(
    async () => {
      count++;
      return Response.json({
        id: album,
        album: { id: album },
        data: [{ id: "123", relationships: { albums: { data: [appleAlbum, appleAlbum] } } }],
      });
    },
    { preconnect: fetch.preconnect },
  );
  expect(await labels(store, [apple, spotify, spotify, spotify, spotify], send)).toEqual([
    null,
    null,
    null,
    null,
  ]);
  expect(count).toBe(4);
  const fail = Object.assign(async () => new Response(null, { status: 429 }), {
    preconnect: fetch.preconnect,
  });
  expect(await labels(store, [spotify], fail)).toEqual([null]);
});
