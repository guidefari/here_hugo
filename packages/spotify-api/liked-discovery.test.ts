import { Schema } from "effect";
import { expect, it } from "vitest";
import { syncLikes } from "./liked-discovery";
import { LikedSnapshot } from "./liked-metadata";
import type { LikedTrack } from "./liked-metadata";
import type { likedPage } from "./liked-songs";

const key = "spotify:likes:v1";
const discoveryKey = key + ":discovery";
const id = (n: number) => String(n).padStart(22, "0");
function track(n: number): LikedTrack {
  return {
    trackId: id(n),
    savedAt: n * 1000,
    title: `Song ${n}`,
    artist: "Artist",
    album: "Album",
  };
}
const range = (from: number, to: number) =>
  Array.from({ length: from - to + 1 }, (_, i) => track(from - i));
function memory() {
  const data = new Map<string, string>();
  const writes: Array<{ key: string; expirationTtl: number | undefined }> = [];
  return {
    data,
    writes,
    get: async (key: string) => data.get(key) ?? null,
    put: async (key: string, value: string, options?: { expirationTtl: number }) => {
      data.set(key, value);
      writes.push({ key, expirationTtl: options?.expirationTtl });
    },
  };
}
function provider(tracks: ReadonlyArray<LikedTrack>) {
  const offsets: Array<number> = [];
  return {
    offsets,
    read: async (offset: number): Promise<typeof likedPage.Type> => {
      offsets.push(offset);
      return {
        offset,
        total: tracks.length,
        next: offset + 50 < tracks.length ? "more" : null,
        items: tracks.slice(offset, offset + 50).map((track) => ({
          added_at: new Date(track.savedAt).toISOString(),
          track: {
            id: track.trackId,
            name: track.title,
            artists: [{ name: track.artist }],
            album: { name: track.album, id: null },
            duration_ms: null,
            external_ids: { isrc: null },
          },
        })),
      };
    },
  };
}
const snapshot = (store: ReturnType<typeof memory>) =>
  Schema.decodeUnknownSync(Schema.fromJsonString(LikedSnapshot))(store.data.get(key));
async function initialize(store: ReturnType<typeof memory>, tracks: ReadonlyArray<LikedTrack>) {
  await store.put(key, JSON.stringify({ checked: 1, completed: 1, tracks }));
}
const seed = async () => [];

it("polls an unchanged head once without rescanning incomplete metadata, stale snapshots or staging", async () => {
  const store = memory();
  await initialize(store, range(100, 1));
  await store.put(key + ":scan", JSON.stringify({ total: 100, tracks: [] }));
  const api = provider(range(100, 1));
  expect(await syncLikes(store, 100_000_000, api.read, seed)).toBe("polled");
  expect(api.offsets).toEqual([0]);
  expect(snapshot(store)).toMatchObject({ checked: 100_000_000, completed: 1 });
  expect(snapshot(store).tracks[99]?.durationMs).toBeUndefined();
  expect(await syncLikes(store, 100_000_000, api.read, seed)).toBeUndefined();
  expect(api.offsets).toEqual([0]);
});

it("merges new likes and captured metadata, distinguishes known null from untouched undefined", async () => {
  const store = memory();
  await initialize(store, range(100, 1));
  const api = provider(range(102, 1));
  await syncLikes(store, 2, api.read, seed);
  expect(api.offsets).toEqual([0]);
  expect(snapshot(store).tracks).toHaveLength(102);
  expect(snapshot(store).tracks[0]).toMatchObject({
    trackId: id(102),
    durationMs: null,
    albumId: null,
    isrc: null,
  });
  expect(snapshot(store).tracks.at(-1)?.durationMs).toBeUndefined();
});

it("resumes more than fifty new likes across bounded calls without stopping at its own additions", async () => {
  const store = memory();
  await initialize(store, range(100, 1));
  const api = provider(range(340, 1));
  expect(await syncLikes(store, 2, api.read, seed)).toBe("staged");
  expect(api.offsets).toEqual([0, 50, 100]);
  expect(snapshot(store).tracks).toHaveLength(250);
  expect(await syncLikes(store, 3, api.read, seed)).toBe("polled");
  expect(api.offsets).toEqual([0, 50, 100, 0, 150, 200]);
  expect(snapshot(store).tracks).toHaveLength(340);
  expect(await syncLikes(store, 4, api.read, seed)).toBe("polled");
  expect(snapshot(store).tracks).toHaveLength(340);
  expect(snapshot(store).completed).toBe(1);
});

it("reuses known metadata when a head response omits it", async () => {
  const store = memory();
  await initialize(store, [
    { ...track(1), albumId: id(9), durationMs: 180_000, isrc: "USQE92100257" },
  ]);
  await syncLikes(
    store,
    2,
    async () => ({
      offset: 0,
      total: 1,
      next: null,
      items: [
        {
          added_at: new Date(1000).toISOString(),
          track: {
            id: id(1),
            name: "Song 1",
            artists: [{ name: "Artist" }],
            album: { name: "Album" },
          },
        },
      ],
    }),
    seed,
  );
  expect(snapshot(store).tracks[0]).toMatchObject({
    albumId: id(9),
    durationMs: 180_000,
    isrc: "USQE92100257",
  });
});

it("persists each validated page before provider failure and retains its cursor through long cooldowns", async () => {
  const store = memory();
  await initialize(store, range(100, 1));
  const api = provider(range(360, 1));
  await expect(
    syncLikes(
      store,
      2,
      async (offset) => {
        if (offset === 100) {
          throw new Error("429");
        }
        return api.read(offset);
      },
      seed,
    ),
  ).rejects.toThrow("429");
  expect(snapshot(store).tracks).toHaveLength(200);
  expect(
    store.writes
      .filter((write) => write.key === discoveryKey)
      .every((write) => write.expirationTtl === undefined),
  ).toBe(true);
  await syncLikes(store, 100_000_000, api.read, seed);
  expect(api.offsets).toEqual([0, 50, 0, 100, 150]);
  await syncLikes(store, 100_000_001, api.read, seed);
  expect(snapshot(store).tracks).toHaveLength(360);
});

it("resets a changing head without mistaking additions from the previous traversal for an anchor", async () => {
  const store = memory();
  await initialize(store, range(100, 1));
  await syncLikes(store, 2, provider(range(340, 1)).read, seed);
  const api = provider(range(345, 1));
  expect(await syncLikes(store, 3, api.read, seed)).toBe("staged");
  expect(api.offsets).toEqual([0, 50, 100]);
  expect(await syncLikes(store, 4, api.read, seed)).toBe("polled");
  expect(api.offsets).toEqual([0, 50, 100, 0, 150, 200]);
  expect(snapshot(store).tracks).toHaveLength(345);
});

it("does not mistake same-timestamp additions for the original anchor after a reset", async () => {
  const store = memory();
  await initialize(store, range(100, 1));
  const tied = (n: number) =>
    range(n, 1).map(({ trackId, title, artist, album, savedAt }) => ({
      trackId,
      title,
      artist,
      album,
      savedAt: Math.min(savedAt, 100_000),
    }));
  await syncLikes(store, 2, provider(tied(340)).read, seed);
  const api = provider(tied(345));
  expect(await syncLikes(store, 3, api.read, seed)).toBe("staged");
  expect(await syncLikes(store, 4, api.read, seed)).toBe("polled");
  expect(snapshot(store).tracks).toHaveLength(345);
  expect(api.offsets).toEqual([0, 50, 100, 0, 150, 200]);
});

it("stops below the original anchor page if those fifty tracks disappear during discovery", async () => {
  const store = memory();
  await initialize(store, range(5000, 1));
  await syncLikes(store, 2, provider(range(5240, 1)).read, seed);
  const api = provider([...range(5245, 5001), ...range(4950, 1)]);
  expect(await syncLikes(store, 3, api.read, seed)).toBe("staged");
  expect(await syncLikes(store, 4, api.read, seed)).toBe("polled");
  expect(api.offsets).toEqual([0, 50, 100, 0, 150, 200]);
  expect(snapshot(store).tracks).toHaveLength(5245);
});

it("never deletes membership or starts an audit just because the provider total shrinks", async () => {
  const store = memory();
  await initialize(store, range(100, 1));
  const api = provider(range(99, 1));
  await syncLikes(store, 2, api.read, seed);
  expect(api.offsets).toEqual([0]);
  expect(snapshot(store).tracks).toHaveLength(100);
  expect(snapshot(store).tracks.some((track) => track.trackId === id(100))).toBe(true);
});

it("stops at an existing head even when every original top-fifty item was removed", async () => {
  const store = memory();
  await initialize(store, range(200, 1));
  const api = provider(range(140, 1));
  await syncLikes(store, 2, api.read, seed);
  expect(api.offsets).toEqual([0]);
  expect(snapshot(store).tracks).toHaveLength(200);
});

it("rejects a changed continuation total without losing already discovered pages", async () => {
  const store = memory();
  await initialize(store, range(100, 1));
  const api = provider(range(340, 1));
  await expect(
    syncLikes(
      store,
      2,
      async (offset) => {
        const page = await api.read(offset);
        return offset === 100 ? { ...page, total: page.total - 1 } : page;
      },
      seed,
    ),
  ).rejects.toThrow("Incomplete Spotify library page");
  expect(snapshot(store).tracks).toHaveLength(200);
  expect(snapshot(store).completed).toBe(1);
  await syncLikes(store, 3, api.read, seed);
  await syncLikes(store, 4, api.read, seed);
  expect(snapshot(store).tracks).toHaveLength(340);
});

it.each(["timestamp", "id", "count", "offset", "next", "total"])(
  "rejects an invalid %s without publishing the invalid page",
  async (kind) => {
    const store = memory();
    await initialize(store, range(100, 1));
    const page = await provider(range(102, 1)).read(0);
    const item = page.items[0];
    if (!item) {
      throw new Error("Missing fixture");
    }
    const items = [...page.items];
    if (kind === "timestamp") {
      items[0] = { ...item, added_at: "invalid" };
    }
    if (kind === "id") {
      items[0] = { ...item, track: { ...item.track, id: "invalid" } };
    }
    const invalid = {
      ...page,
      items: kind === "count" ? items.slice(1) : items,
      offset: kind === "offset" ? 1 : 0,
      next: kind === "next" ? null : page.next,
      total: kind === "total" ? -1 : page.total,
    };
    await expect(syncLikes(store, 2, async () => invalid, seed)).rejects.toThrow();
    expect(snapshot(store).tracks).toHaveLength(100);
    expect(snapshot(store).checked).toBe(1);
  },
);
