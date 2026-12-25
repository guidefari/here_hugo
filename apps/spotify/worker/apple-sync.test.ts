import { expect, it } from "vitest";
import { Schema } from "effect";
import { visibleListening } from "../../../packages/spotify-api/listening";
import { SavedCursor, SavedFilter } from "../../../packages/spotify-api/saved-library";
import { syncApple } from "./apple-sync";
import { liveApple, Snapshot, snapshotKey } from "./apple-snapshot";

function storage() {
  const entries = new Map<string, string>();
  return {
    get: async (key: string) => entries.get(key) ?? null,
    put: async (key: string, value: string) => {
      entries.set(key, value);
    },
    delete: async (key: string) => {
      entries.delete(key);
    },
  };
}
const filter = SavedFilter.make({ service: "apple_music", q: "", kind: "track" });
function songs(offset: number, total = 701) {
  const items = Array.from({ length: Math.min(100, total - offset) }, (_, i) => {
    const id = String(offset + i + 1).padStart(3, "0");
    return {
      id: `library-${id}`,
      type: "library-songs",
      attributes: { name: `Song ${id}`, artistName: "X", albumName: "Y" },
      relationships: {
        catalog: {
          data: [
            {
              id: String(offset + i + 1),
              type: "songs",
              attributes: {
                name: "catalog",
                artwork: { url: "https://is1.mzstatic.com/image/a/{w}x{h}.jpg" },
                isrc: "USQE92100257",
              },
            },
          ],
        },
      },
    };
  });
  return { items, total, nextOffset: offset + items.length < total ? offset + items.length : null };
}

const read = async (offset: number) => songs(offset);
it("keeps the old library during interrupted scans and publishes a complete verified scan", async () => {
  const store = storage();
  const key = snapshotKey("track");
  await syncApple(store, "track", "za", 1, async (offset) => songs(offset, 2));
  const original = await store.get(key);
  expect(await syncApple(store, "track", "za", 2, read)).toBe("staged");
  expect(await store.get(key)).toBe(original);
  await expect(
    syncApple(store, "track", "za", 3, async (offset) =>
      offset === 600 ? songs(500) : songs(offset),
    ),
  ).rejects.toThrow();
  expect(await store.get(key)).toBe(original);
  expect(await syncApple(store, "track", "za", 4, read)).toBe("staged");
  expect(await syncApple(store, "track", "za", 5, read)).toBe("published");
  expect(await store.get(`${key}:scan`)).toBeNull();
  const hidden = { ...visibleListening, tracks: ["apple:song:1"] };
  const page = await liveApple(store, filter, null, hidden);
  expect(page?.items).toHaveLength(20);
  expect(page?.items[0]?.title).toBe("Song 002");
  expect(JSON.stringify(page)).not.toMatch(/library-|isrc|Song 001|durationMs/);
  expect(Object.keys(page?.artwork ?? {})).toHaveLength(20);
  const cursor = Schema.decodeUnknownSync(Schema.fromJsonString(SavedCursor))(page?.nextCursor);
  expect((await liveApple(store, filter, cursor, hidden))?.items[0]?.title).toBe("Song 022");
  expect((await liveApple(store, { ...filter, q: "701" }, null, hidden))?.items).toHaveLength(1);
  expect(
    (await liveApple(store, filter, null, { ...visibleListening, artists: ["X"] }))?.items,
  ).toEqual([]);
  await syncApple(store, "track", "za", 6, async (offset) => songs(offset, 1));
  expect((await liveApple(store, filter, null, visibleListening))?.items).toHaveLength(1);
});

it("rejects repeated IDs and a changed final head", async () => {
  const store = storage();
  await expect(
    syncApple(store, "track", "za", 1, async (offset) => {
      const page = songs(offset, 101);
      if (offset && page.items[0]) {
        page.items[0].id = "library-001";
      }
      return page;
    }),
  ).rejects.toThrow("Duplicate");
  let calls = 0;
  await expect(
    syncApple(store, "track", "za", 2, async (offset) => songs(offset, ++calls === 3 ? 102 : 101)),
  ).rejects.toThrow("moved");
  expect(await store.get(snapshotKey("track"))).toBeNull();
});

it("searches and ranks the full Apple snapshot before pagination, preserving privacy and artwork", async () => {
  const store = storage();
  await store.put(
    snapshotKey("track"),
    JSON.stringify({
      checked: 1,
      items: Array.from({ length: 45 }, (_, n) => ({
        title: n < 22 ? "Déjà-vu reprise" : "Déjà-vu",
        artist: "Beyoncé",
        album: "Été",
        url: `https://music.apple.com/za/song/${n + 1}`,
        savedAt: null,
        image: "https://is1.mzstatic.com/image/a/240x240.jpg",
        isrc: "PRIVATE",
        durationMs: 180_000,
      })),
    }),
  );
  const hidden = { ...visibleListening, tracks: ["apple:song:23"] };
  const selected = { ...filter, q: "deja vu" };
  const first = await liveApple(store, selected, null, hidden);
  expect(first?.items).toHaveLength(20);
  expect(first?.items[0]?.url).toBe("https://music.apple.com/za/song/24");
  expect(first?.items.every((item) => item.title === "Déjà-vu")).toBe(true);
  const cursor = Schema.decodeUnknownSync(Schema.fromJsonString(SavedCursor))(first?.nextCursor);
  const last = await liveApple(store, selected, cursor, hidden);
  expect(last?.items).toHaveLength(20);
  const finalCursor = Schema.decodeUnknownSync(Schema.fromJsonString(SavedCursor))(
    last?.nextCursor,
  );
  const final = await liveApple(store, selected, finalCursor, hidden);
  const items = [...(first?.items ?? []), ...(last?.items ?? []), ...(final?.items ?? [])];
  expect(items).toHaveLength(44);
  expect(new Set(items.map((item) => item.url)).size).toBe(44);
  expect(final?.nextCursor).toBeNull();
  expect(Object.keys(first?.artwork ?? {})).toHaveLength(20);
  expect(JSON.stringify(items)).not.toMatch(/isrc|PRIVATE|durationMs/);
  expect(
    (await liveApple(store, { ...filter, q: "beyonce ete deja" }, null, hidden))?.items,
  ).toHaveLength(20);
  expect((await liveApple(store, { ...filter, q: "beyonce absent" }, null, hidden))?.items).toEqual(
    [],
  );
});

it("requires explicit playlist visibility and a single catalog identity, and expires stale views", async () => {
  const store = storage();
  const playlist = SavedFilter.make({ ...filter, kind: "playlist" });
  const list = (now: number) => liveApple(store, playlist, null, visibleListening, now);
  expect((await list(1))?.items).toEqual([]);
  const catalog = {
    id: "pl.abc",
    type: "playlists",
    attributes: {
      name: "Public",
      artwork: { url: "https://is1.mzstatic.com/image/thumb/a.jpg?secret" },
    },
  };
  const items = [true, false, undefined, true, true].map((flag, i) => ({
    id: `private-${i}`,
    type: "library-playlists",
    attributes: flag === undefined ? { name: "private" } : { name: "private", isPublic: flag },
    relationships: { catalog: { data: i === 3 ? [] : [catalog, ...(i === 4 ? [catalog] : [])] } },
  }));
  await syncApple(store, "playlist", "za", 2, async () => ({
    items,
    total: items.length,
    nextOffset: null,
  }));
  const page = await list(3);
  expect(page?.items.map((i) => i.title)).toEqual(["Public"]);
  expect(await store.get(snapshotKey("playlist"))).not.toMatch(/private|secret/);
  expect((await list(3_600_003))?.items).toEqual([]);
});

it("leaves baseline items undated and stamps seenAt only on newly appearing items", async () => {
  const store = storage();
  const key = snapshotKey("track");
  const decode = Schema.decodeUnknownSync(Schema.fromJsonString(Snapshot));

  await syncApple(store, "track", "za", 100, async (offset) => songs(offset, 2));
  const first = decode(await store.get(key));
  expect(first.items.map((item) => [item.title, item.seenAt])).toEqual([
    ["Song 001", undefined],
    ["Song 002", undefined],
  ]);

  await syncApple(store, "track", "za", 200, async (offset) => songs(offset, 3));
  const second = decode(await store.get(key));
  expect(second.items.map((item) => [item.title, item.seenAt])).toEqual([
    ["Song 001", undefined],
    ["Song 002", undefined],
    ["Song 003", 200],
  ]);

  await syncApple(store, "track", "za", 300, async (offset) => songs(offset, 4));
  const third = decode(await store.get(key));
  expect(third.items.map((item) => [item.title, item.seenAt])).toEqual([
    ["Song 001", undefined],
    ["Song 002", undefined],
    ["Song 003", 200],
    ["Song 004", 300],
  ]);
});
