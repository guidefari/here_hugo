import { expect, it } from "vitest";
import { Schema } from "effect";
import worker from "./index";
import { libraryAlbum } from "./library-album";
import { LibraryAlbumPage } from "../shared/library-album";
import { visibleListening } from "../../../packages/spotify-api/listening";

const id = (n: number) => String(n).padStart(22, "0");
const decodePage = Schema.decodeUnknownSync(LibraryAlbumPage);
const track = (n: number, albumId: string | null = id(90)) => ({
  trackId: id(n),
  albumId,
  title: `Song ${n}`,
  artist: n % 2 ? "Artist, Collaborator" : "Artist",
  album: "Same album",
  savedAt: 1000 - n,
  durationMs: 100_000,
  isrc: "PRIVATE_ISRC",
  accountId: "PRIVATE_ACCOUNT",
});
const request = (query = `service=spotify&id=${id(90)}`, method = "GET") =>
  new Request(`https://music.test/api/listening/library/album?${query}`, { method });
function store(
  tracks = [track(0)],
  hidden = visibleListening,
  raw: string | null = JSON.stringify({ checked: 2, completed: 1, tracks }),
) {
  const reads: Array<string> = [];
  return {
    reads,
    get: async (key: string) => {
      reads.push(key);
      if (key === "spotify:likes:v1") {
        return raw;
      }
      if (key === "listening:hidden") {
        return JSON.stringify(hidden);
      }
      throw new Error(`Unexpected read: ${key}`);
    },
    put: async () => {
      throw new Error("Album detail must not write");
    },
  };
}

it("routes cached album detail without D1, assets, provider reads or storage writes", async () => {
  const current = store([track(2), track(1), track(0), track(3, id(91)), track(4, null)]);
  const response = await worker.fetch(request(), {
    CURRENT: current,
    ASSETS: {
      fetch: async () => {
        throw new Error("No asset fallback");
      },
    },
  });
  expect(response.status).toBe(200);
  const page = decodePage(await response.json());
  expect(page).toMatchObject({
    service: "spotify",
    id: id(90),
    title: "Same album",
    credits: ["Artist", "Artist, Collaborator"],
    url: `https://open.spotify.com/album/${id(90)}`,
    image: null,
    total: 3,
    offset: 0,
    nextOffset: null,
  });
  expect(page.items.map((item) => item.title)).toEqual(["Song 0", "Song 1", "Song 2"]);
  const ordered = decodePage(
    await (await libraryAlbum(request(), store([track(0), track(1), track(2)]))).json(),
  );
  expect(page.revision).toBe(ordered.revision);
  expect(current.reads.sort()).toEqual([
    "bandcamp:played-albums:v1",
    "listening:hidden",
    "spotify:artist-credits:v1",
    "spotify:likes:v1",
  ]);
  expect(JSON.stringify(page)).not.toMatch(/PRIVATE|isrc|durationMs|accountId|trackId/);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
});

it("filters visibility before title, credits, counts and 20-item pagination", async () => {
  const tracks = Array.from({ length: 44 }, (_, n) => track(n));
  const hidden = {
    ...visibleListening,
    tracks: Array.from({ length: 3 }, (_, n) => `spotify:track:${id(n)}`),
  };
  const current = store(
    tracks.map((item, n) => ({
      ...item,
      album: n < 3 ? "Hidden title" : "Visible title",
      artist: n < 3 ? "Hidden credit" : item.artist,
    })),
    hidden,
  );
  const first = decodePage(await (await libraryAlbum(request(), current)).json());
  const second = decodePage(
    await (
      await libraryAlbum(
        request(`service=spotify&id=${id(90)}&offset=20&revision=${first.revision}`),
        current,
      )
    ).json(),
  );
  const third = decodePage(
    await (
      await libraryAlbum(
        request(`service=spotify&id=${id(90)}&offset=40&revision=${first.revision}`),
        current,
      )
    ).json(),
  );
  expect(first).toMatchObject({ title: "Visible title", total: 41, nextOffset: 20 });
  expect(first.items).toHaveLength(20);
  expect(second.items).toHaveLength(20);
  expect(second.offset).toBe(20);
  expect(second.revision).toBe(first.revision);
  expect(second.nextOffset).toBe(40);
  expect(third.items).toHaveLength(1);
  expect(third.offset).toBe(40);
  expect(third.revision).toBe(first.revision);
  expect(third.nextOffset).toBeNull();
  const items = [...first.items, ...second.items, ...third.items];
  expect(new Set(items.map((item) => item.url)).size).toBe(41);
  expect(items[0]?.title).toBe("Song 3");
  expect(JSON.stringify([first, second, third])).not.toMatch(/Hidden/);
  const beyond = await libraryAlbum(
    request(`service=spotify&id=${id(90)}&offset=900&revision=${first.revision}`),
    current,
  );
  expect(beyond.status).toBe(409);
  expect(await beyond.text()).toBe("");
  const end = decodePage(
    await (
      await libraryAlbum(
        request(`service=spotify&id=${id(90)}&offset=41&revision=${first.revision}`),
        current,
      )
    ).json(),
  );
  expect(end).toMatchObject({ total: 41, offset: 41, items: [], nextOffset: null });
});

it.each([20, 21])("bounds the next page for %i visible saves", async (count) => {
  const current = store(Array.from({ length: count }, (_, n) => track(n)));
  const page = decodePage(await (await libraryAlbum(request(), current)).json());
  expect(page.items).toHaveLength(20);
  expect(page.nextOffset).toBe(count === 20 ? null : 20);
});

it.each([19, 20])("rejects continuation when 21 cached saves shrink to %i", async (count) => {
  const tracks = Array.from({ length: 21 }, (_, n) => track(n));
  const first = decodePage(await (await libraryAlbum(request(), store(tracks))).json());
  const response = await libraryAlbum(
    request(`service=spotify&id=${id(90)}&offset=20&revision=${first.revision}`),
    store(tracks.slice(0, count)),
  );
  expect(response.status).toBe(409);
  expect(await response.text()).toBe("");
});

it.each([
  { name: "same-count replacement", replacement: track(99) },
  { name: "title", replacement: { ...track(20), title: "Changed title" } },
  { name: "credit", replacement: { ...track(20), artist: "Changed credit" } },
  { name: "album title", replacement: { ...track(20), album: "Changed album" } },
  { name: "saved order", replacement: { ...track(20), savedAt: 2000 } },
])("rejects continuation after a visible $name change", async ({ replacement }) => {
  const tracks = Array.from({ length: 21 }, (_, n) => track(n));
  const first = decodePage(await (await libraryAlbum(request(), store(tracks))).json());
  const changed = store([...tracks.slice(0, 20), replacement]);
  const response = await libraryAlbum(
    request(`service=spotify&id=${id(90)}&offset=20&revision=${first.revision}`),
    changed,
  );
  expect(response.status).toBe(409);
  expect(await response.text()).toBe("");
  const refreshed = decodePage(await (await libraryAlbum(request(), changed)).json());
  expect(refreshed.offset).toBe(0);
  expect(refreshed.items).toHaveLength(20);
  expect(refreshed.revision).not.toBe(first.revision);
});

it("rejects continuation after visibility changes and returns 404 when all rows become hidden", async () => {
  const tracks = Array.from({ length: 21 }, (_, n) => track(n));
  const first = decodePage(await (await libraryAlbum(request(), store(tracks))).json());
  const continuation = request(`service=spotify&id=${id(90)}&offset=20&revision=${first.revision}`);
  const hidden = { ...visibleListening, tracks: [`spotify:track:${id(0)}`] };
  const changed = await libraryAlbum(continuation, store(tracks, hidden));
  expect(changed.status).toBe(409);
  expect(await changed.text()).toBe("");
  const allHidden = {
    ...visibleListening,
    tracks: tracks.map((item) => `spotify:track:${item.trackId}`),
  };
  const missing = await libraryAlbum(continuation, store(tracks, allHidden));
  expect(missing.status).toBe(404);
  expect(await missing.text()).toBe("");
});

it("fingerprints only ordered public album rows, not private metadata, hidden rows or unrelated saves", async () => {
  const hidden = { ...visibleListening, tracks: [`spotify:track:${id(1)}`] };
  const first = decodePage(
    await (await libraryAlbum(request(), store([track(0), track(1)], hidden))).json(),
  );
  const changed = store(
    [
      {
        ...track(0),
        durationMs: 200_000,
        isrc: "CHANGED_PRIVATE_ISRC",
        accountId: "CHANGED_PRIVATE_ACCOUNT",
      },
      {
        ...track(1),
        title: "Hidden changed title",
        artist: "Hidden changed credit",
        savedAt: 2000,
      },
      track(5, id(91)),
    ],
    { ...hidden, artists: ["Unrelated hidden artist"] },
  );
  const current = decodePage(await (await libraryAlbum(request(), changed)).json());
  expect(first.revision).toBe("5ed4b81b29f84392e45defd06288949f04a3f88046fabfa22a059e78fc8f373c");
  expect(current.revision).toBe(first.revision);
  expect(JSON.stringify(current)).not.toMatch(/PRIVATE|Hidden|Unrelated|durationMs|isrc|accountId/);
});

it("accepts a matching revision at offset zero and rejects a stale supplied revision", async () => {
  const current = store();
  const first = decodePage(await (await libraryAlbum(request(), current)).json());
  const matching = await libraryAlbum(
    request(`service=spotify&id=${id(90)}&offset=0&revision=${first.revision}`),
    current,
  );
  expect(matching.status).toBe(200);
  expect(decodePage(await matching.json()).revision).toBe(first.revision);
  const stale = await libraryAlbum(
    request(`service=spotify&id=${id(90)}&offset=0&revision=${"0".repeat(64)}`),
    current,
  );
  expect(stale.status).toBe(409);
  expect(await stale.text()).toBe("");
});

it("orders equal saved timestamps by descending ID and uses visible metadata for the same ID", async () => {
  const current = store([
    { ...track(0), savedAt: 100, album: "Older display" },
    { ...track(1), savedAt: 100, album: "Current display" },
  ]);
  const page = decodePage(await (await libraryAlbum(request(), current)).json());
  expect(page.title).toBe("Current display");
  expect(page.items.map((item) => item.title)).toEqual(["Song 1", "Song 0"]);
});

it.each([
  { ...visibleListening, tracks: [`spotify:track:${id(0)}`] },
  { ...visibleListening, artists: ["Artist"] },
  { ...visibleListening, albums: [{ artist: "Artist", album: "Same album" }] },
])("returns no metadata when every matching row is hidden", async (hidden) => {
  const response = await libraryAlbum(request(), store([track(0)], hidden));
  expect(response.status).toBe(404);
  expect(await response.text()).toBe("");
});

it("does not group by album names or treat missing album IDs as identity", async () => {
  expect((await libraryAlbum(request(), store([track(0, id(91)), track(1, null)]))).status).toBe(
    404,
  );
});

it("uses only stored visible titles and does not invent missing album metadata", async () => {
  const current = store([
    { ...track(0), album: "" },
    { ...track(1), album: "Stored title" },
  ]);
  const page = decodePage(await (await libraryAlbum(request(), current)).json());
  expect(page.title).toBe("Stored title");
  const unavailable = await libraryAlbum(request(), store([{ ...track(0), album: "" }]));
  expect(unavailable.status).toBe(503);
});

it.each([
  null,
  "{",
  "{}",
  JSON.stringify({ checked: 1, completed: 0, tracks: [track(0)] }),
  JSON.stringify({ checked: 1, completed: 1, tracks: [{ ...track(0), albumId: "../private" }] }),
])("fails closed on missing, incomplete or malformed cache: %s", async (raw) => {
  const response = await libraryAlbum(request(), store([], visibleListening, raw));
  expect(response.status).toBe(503);
});

it("fails closed on storage and visibility failures", async () => {
  const broken = {
    ...store(),
    get: async () => {
      throw new Error("offline");
    },
  };
  expect((await libraryAlbum(request(), broken)).status).toBe(503);
  const malformed = { ...store(), get: async () => "{" };
  expect((await libraryAlbum(request(), malformed)).status).toBe(503);
});

it.each([
  "",
  `id=${id(90)}`,
  `service=apple_music&id=${id(90)}`,
  "service=spotify&id=../private",
  "service=spotify&id=short",
  `service=spotify&id=${id(90)}&offset=-1`,
  `service=spotify&id=${id(90)}&offset=1.5`,
  `service=spotify&id=${id(90)}&offset=1e2`,
  `service=spotify&id=${id(90)}&offset=`,
  `service=spotify&id=${id(90)}&offset=9007199254740992`,
  `service=spotify&id=${id(90)}&offset=0&offset=20`,
  `service=spotify&id=${id(90)}&offset=20`,
  `service=spotify&id=${id(90)}&revision=`,
  `service=spotify&id=${id(90)}&revision=${"a".repeat(63)}`,
  `service=spotify&id=${id(90)}&revision=${"A".repeat(64)}`,
  `service=spotify&id=${id(90)}&revision=${"g".repeat(64)}`,
  `service=spotify&id=${id(90)}&extra=${"x".repeat(256)}`,
])("rejects invalid filters before reading cache: %s", async (query) => {
  const current = store();
  expect((await libraryAlbum(request(query), current)).status).toBe(400);
  expect(current.reads).toEqual([]);
});

it("only accepts GET", async () => {
  const current = store();
  const response = await libraryAlbum(request(undefined, "POST"), current);
  expect(response.status).toBe(405);
  expect(response.headers.get("Allow")).toBe("GET");
  expect(current.reads).toEqual([]);
});
