import { expect, it } from "vitest";
import { collectLabels } from "./label-sync";
import { labelLibrary, releaseMetadata, indexKey, readIndex } from "./record-labels";
import { musicBrainzLabel } from "./label-catalog";
import { spotifyEdition } from "./recording-directory";
import { visibleListening } from "../../../packages/spotify-api/listening";
import { cooldownKeys } from "../../../packages/spotify-api/cooldown";
import { factsKey } from "./label-facts";
import { LabelLibrary, labelImagesKey } from "../shared/labels";
import { Schema } from "effect";

const albumId = "a".repeat(22);
const barcode = "123456789012";
const songs = ["b", "c"].map((letter) => ({
  trackId: letter.repeat(22),
  albumId,
  title: letter,
  artist: "Artist",
  album: "LP",
  savedAt: 1,
}));
const url = "https://music.apple.com/za/song/123";
function fixture() {
  const entries = new Map([
    ["spotify:likes:v1", JSON.stringify({ tracks: songs })],
    ["grant", '{"access":"example"}'],
    ["apple:grant", '{"developer":"example"}'],
  ]);
  const store = {
    get: async (k: string) => entries.get(k) ?? null,
    put: async (k: string, v: string) => {
      entries.set(k, v);
    },
  };
  const page = () => labelLibrary(new Request("https://music.test/api/listening/labels"), store);
  return { entries, store, page };
}
const result = {
  count: 1,
  releases: [{ barcode, "label-info": [{ label: { name: "Imprint" } }] }],
};
it("serves read-only enrichment diagnostics without exposing cached labels outside the visible library", async () => {
  const { entries, store } = fixture();
  const now = Date.UTC(2026, 11, 21, 12);
  entries.set(
    indexKey,
    JSON.stringify({
      releases: {
        [`https://open.spotify.com/album/${albumId}`]: {
          label: "Imprint",
          barcode,
          image: null,
          checked: now,
        },
      },
      links: {},
      fallback: {},
      next: now,
      turn: 0,
    }),
  );
  entries.set(
    factsKey,
    JSON.stringify({
      labels: {},
      checked: { imprint: now - 1, "not in library": now },
      retry: {},
    }),
  );
  entries.set(
    "catalog:limits:v1:musicbrainz",
    JSON.stringify({
      until: now + 1000,
      next: 0,
      failures: 1,
    }),
  );
  const response = await labelLibrary(
    new Request("https://music.test/api/listening/labels"),
    {
      get: store.get,
      put: async () => {
        throw new Error("Read-only status cannot write");
      },
    },
    undefined,
    now,
  );
  expect(response.status).toBe(200);
  const body = Schema.decodeUnknownSync(LabelLibrary)(await response.json());
  expect(body.enrichment).toMatchObject({
    eligible: 1,
    processed: 1,
    sourced: 0,
    noMatch: 1,
    retrying: 0,
    pending: 0,
    providers: {
      musicbrainz: { status: "cooldown", retryAt: now + 1000, failures: 1 },
      wikidata: { status: "ready", failures: 0 },
    },
  });
});
it("keeps the labels response available when enrichment storage cannot be read", async () => {
  const { store } = fixture();
  const response = await labelLibrary(new Request("https://music.test/api/listening/labels"), {
    get: async (key) => {
      if (key === factsKey) {
        throw new Error("Unavailable");
      }
      return store.get(key);
    },
    put: store.put,
  });
  expect(response.status).toBe(200);
  const body = Schema.decodeUnknownSync(LabelLibrary)(await response.json());
  expect(body.enrichment).toBeNull();
});
it("does not report malformed enrichment state as an empty or completed backlog", async () => {
  const { store, entries } = fixture();
  entries.set(factsKey, "malformed");
  const response = await labelLibrary(
    new Request("https://music.test/api/listening/labels"),
    store,
  );
  expect(response.status).toBe(200);
  const body = Schema.decodeUnknownSync(LabelLibrary)(await response.json());
  expect(body.enrichment).toBeNull();
  expect(entries.get(factsKey)).toBe("malformed");
});
it("skips a cooled MusicBrainz endpoint while continuing other catalog work", async () => {
  const { entries, store } = fixture();
  entries.set(
    indexKey,
    JSON.stringify({
      releases: {
        [`https://open.spotify.com/album/${albumId}`]: {
          label: null,
          barcode,
          image: null,
          checked: 0,
        },
      },
      links: {},
      fallback: {},
      next: 0,
      turn: 1,
    }),
  );
  entries.set(
    "catalog:limits:v1:musicbrainz",
    JSON.stringify({
      until: 7_200_000,
      next: 0,
      failures: 1,
    }),
  );
  entries.set(
    "apple:library:v1:track",
    JSON.stringify({
      checked: 1,
      items: [
        {
          url,
          title: "Track",
          artist: "Artist",
          album: "Album",
          image: null,
          isrc: null,
          durationMs: null,
          savedAt: null,
        },
      ],
    }),
  );
  const requests: Array<string> = [];
  const send = Object.assign(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      requests.push(request.url);
      return Response.json({ data: [] });
    },
    { preconnect: fetch.preconnect },
  );
  await collectLabels(store, 300_000, send);
  expect(requests).toHaveLength(1);
  expect(requests[0]).toContain("api.music.apple.com");
});
it("shares one album lookup, resolves a missing label by barcode and filters current visibility", async () => {
  const { entries, store, page } = fixture();
  const requests: Array<Request> = [];
  const send = Object.assign(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const req = new Request(input, init);
      requests.push(req);
      return Response.json(
        req.url.includes("musicbrainz")
          ? result
          : { albums: [{ id: albumId, external_ids: { upc: barcode } }] },
      );
    },
    { preconnect: fetch.preconnect },
  );
  await collectLabels(store, 0, send);
  await collectLabels(store, 1, send);
  expect(requests.map((r) => r.url)).toEqual([`https://api.spotify.com/v1/albums?ids=${albumId}`]);
  await collectLabels(store, 300_000, send);
  await collectLabels(store, 600_000, send);
  expect(requests).toHaveLength(2);
  expect(requests[1]?.headers.has("Authorization")).toBe(false);
  expect(requests[0]?.redirect).toBe("manual");
  expect(await (await page()).json()).toMatchObject({
    items: [{ label: "Imprint" }, { label: "Imprint" }],
  });
  const editions = songs.map((song) => spotifyEdition(song.trackId, song));
  expect(await releaseMetadata(store, editions)).toMatchObject([
    { label: "Imprint" },
    { label: "Imprint" },
  ]);
  entries.set("listening:hidden", JSON.stringify({ ...visibleListening, artists: ["Artist"] }));
  expect(await (await page()).json()).toMatchObject({ items: [] });
  entries.set("listening:hidden", "malformed");
  expect((await page()).status).toBe(503);
});
it("uses the bundled Apple release once for saved albums and songs", async () => {
  const { store, entries, page } = fixture();
  const item = {
    url,
    title: "Track",
    artist: "Artist",
    album: "Album",
    image: null,
    isrc: null,
    durationMs: null,
    savedAt: null,
  };
  entries.set("apple:library:v1:track", JSON.stringify({ checked: 1, items: [item] }));
  entries.set(
    "apple:library:v1:album",
    JSON.stringify({
      checked: 1,
      items: [{ ...item, title: "Album", url: "https://music.apple.com/za/album/45" }],
    }),
  );
  entries.set("spotify:likes:v1", '{"tracks":[]}');
  const data = [{ id: "45", type: "albums", attributes: { recordLabel: "Original" } }];
  let count = 0;
  const send = Object.assign(
    async () => {
      count++;
      return Response.json({
        data: [{ id: "123", type: "songs", relationships: { albums: { data } } }],
      });
    },
    { preconnect: fetch.preconnect },
  );
  await collectLabels(store, 0, send);
  await collectLabels(store, 300_000, send);
  expect(count).toBe(1);
  const response = await page();
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toMatchObject({
    indexing: false,
    items: [{ label: "Original", url }, { label: "Original" }],
  });
});
it("persists a shared Spotify pause without blocking other catalog jobs", async () => {
  const { store, entries } = fixture();
  const send = Object.assign(
    async () => new Response(null, { status: 429, headers: { "Retry-After": "7200" } }),
    { preconnect: fetch.preconnect },
  );
  await collectLabels(store, 0, send);
  expect(JSON.parse(entries.get(indexKey) ?? "")).toMatchObject({ next: 300_000 });
  expect(Number(entries.get(cooldownKeys.catalog))).toBeGreaterThan(Date.now());
  entries.set(
    "apple:library:v1:album",
    JSON.stringify({
      checked: 0,
      items: [
        {
          url: "https://music.apple.com/za/album/45",
          title: "Album",
          artist: "Artist",
          album: "Album",
          image: null,
          isrc: null,
          durationMs: null,
          savedAt: null,
        },
      ],
    }),
  );
  const urls: Array<string> = [];
  const apple = Object.assign(
    async (input: RequestInfo | URL) => {
      urls.push(typeof input === "object" && "url" in input ? input.url : String(input));
      return Response.json({
        data: [{ id: "45", type: "albums", attributes: { recordLabel: "Apple imprint" } }],
      });
    },
    { preconnect: fetch.preconnect },
  );
  await collectLabels(store, 300_000, apple);
  expect(urls).toEqual(["https://api.music.apple.com/v1/catalog/za/albums?ids=45"]);
  expect((await readIndex(store)).releases["https://music.apple.com/za/album/45"]?.label).toBe(
    "Apple imprint",
  );
  expect(musicBrainzLabel({ ...result, count: 2 }, barcode)).toBeNull();
  expect(musicBrainzLabel(result, "987654321012")).toBeNull();
});

it("serves a compact directory summary and single-label detail slices", async () => {
  const { store, entries } = fixture();
  const albumUrl = `https://open.spotify.com/album/${albumId}`;
  const image = {
    url: "https://f4.bcbits.com/img/0022633971_10.jpg",
    source: "https://warprecords.bandcamp.com/",
  };
  entries.set(labelImagesKey, JSON.stringify({ warp: image, "not in library": image }));
  const logo = {
    url: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Warp.svg/330px-Warp.svg.png",
    source: "https://www.wikidata.org/entity/Q1",
  };
  entries.set(
    factsKey,
    JSON.stringify({
      labels: {
        warp: {
          name: "Warp",
          type: null,
          area: null,
          begin: null,
          end: null,
          links: [],
          source: logo.source,
          image: logo.url,
        },
      },
      checked: {},
    }),
  );
  entries.set(
    indexKey,
    JSON.stringify({
      releases: {
        [albumUrl]: { label: "Warp", barcode: null, image: null, checked: 1 },
      },
      links: {},
      fallback: {},
      next: 0,
      turn: 0,
    }),
  );
  const directory = await labelLibrary(
    new Request("https://example.org/api/listening/labels?view=directory"),
    store,
  );
  expect(directory.status).toBe(200);
  expect(await directory.json()).toMatchObject({
    labels: [{ key: "warp", name: "Warp", releases: 1, roster: ["Artist"], image }],
  });
  const detail = await labelLibrary(
    new Request("https://example.org/api/listening/labels?label=WARP"),
    store,
  );
  expect(detail.status).toBe(200);
  const detailBody = Schema.decodeUnknownSync(LabelLibrary)(await detail.json());
  expect(detailBody).toMatchObject({
    items: [{ label: "Warp" }, { label: "Warp" }],
  });
  expect(detailBody.images).toEqual({ warp: image });
  const other = await labelLibrary(
    new Request("https://example.org/api/listening/labels?label=Missing"),
    store,
  );
  expect(await other.json()).toMatchObject({ items: [], images: {} });
  entries.set(labelImagesKey, "malformed");
  const withoutImages = await labelLibrary(
    new Request("https://example.org/api/listening/labels?view=directory"),
    store,
  );
  expect(withoutImages.status).toBe(200);
  expect(await withoutImages.json()).toMatchObject({ labels: [{ name: "Warp", image: logo }] });
});
