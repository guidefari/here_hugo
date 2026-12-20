import { expect, it } from "vitest";
import { Schema } from "effect";
import type { likedPage } from "./liked-songs";
import { completedLikes, liveLikes, repairLikes } from "./liked-songs";
import { visibleListening } from "./listening";
import { SavedCursor, savedInitial } from "./saved-library";
import { historySession, playbackSession } from "./token-store";

function memory() {
  const data = new Map<string, string>();
  return {
    get: async (k: string) => data.get(k) ?? null,
    put: async (k: string, v: string) => {
      data.set(k, v);
    },
    delete: async (k: string) => {
      data.delete(k);
    },
  };
}
const id = (i: number) => String(i).padStart(22, "0");
async function read(offset: number): Promise<typeof likedPage.Type> {
  return {
    offset,
    total: 205,
    next: offset < 200 ? "more" : null,
    items: Array.from({ length: Math.min(50, 205 - offset) }, (_, i) => ({
      added_at: new Date(1_000_000 - offset - i).toISOString(),
      track: {
        id: id(i + offset),
        duration_ms: 180_000,
        external_ids: { isrc: "USQE92100257" },
        name: `Song ${i + offset}`,
        artists: [{ name: "Artist" }],
        album: { name: "Album" },
      },
    })),
  };
}
const seed = async () => [
  { trackId: id(999), title: "Old", artist: "Artist", album: "Album", savedAt: 10 },
];
it("keeps unlikes visible until a complete scan, survives a short page and applies visibility before paging", async () => {
  const store = memory();
  const old = () => liveLikes(store, { ...savedInitial, q: "Old" }, null, visibleListening);
  await repairLikes(store, 1, read, seed);
  expect((await old())?.items).toHaveLength(1);
  await repairLikes(store, 2, read, seed);
  await expect(
    repairLikes(
      store,
      3,
      async (offset) => (offset ? { ...(await read(offset)), items: [] } : read(offset)),
      seed,
    ),
  ).rejects.toThrow();
  expect((await old())?.items).toHaveLength(1);
  await repairLikes(store, 4, read, seed);
  expect((await old())?.items).toHaveLength(0);
  const hidden = { ...visibleListening, tracks: [`spotify:track:${id(0)}`] };
  const page = await liveLikes(store, savedInitial, null, hidden);
  expect(page?.items[0]?.title).toBe("Song 1");
  expect((await completedLikes(store))?.tracks[0]).toMatchObject({
    durationMs: 180_000,
    isrc: "USQE92100257",
  });
  expect(JSON.stringify(page)).not.toMatch(/durationMs|isrc|USQE92100257/);
  const cursor = Schema.decodeUnknownSync(Schema.fromJsonString(SavedCursor))(page?.nextCursor);
  expect((await liveLikes(store, savedInitial, cursor, hidden))?.items[0]?.title).toBe("Song 21");
});
it("checkpoints each repair page so an interruption does not replay validated pages", async () => {
  const store = memory();
  await repairLikes(store, 1, read, seed);
  await expect(
    repairLikes(
      store,
      2,
      async (offset) => {
        if (offset === 100) {
          throw new Error("Provider unavailable");
        }
        return read(offset);
      },
      seed,
    ),
  ).rejects.toThrow("Provider unavailable");
  const pending = Schema.decodeUnknownSync(
    Schema.fromJsonString(
      Schema.Struct({
        total: Schema.Int,
        tracks: Schema.Array(Schema.Struct({ trackId: Schema.String })),
      }),
    ),
  )(await store.get("spotify:likes:v1:scan"));
  expect(pending.tracks).toHaveLength(100);
  const offsets: Array<number> = [];
  await repairLikes(
    store,
    3,
    (offset) => {
      offsets.push(offset);
      return read(offset);
    },
    seed,
  );
  expect(offsets).toEqual([0, 100, 150]);
  const visible = await liveLikes(store, { ...savedInitial, q: "Old" }, null, visibleListening);
  expect(visible?.items).toHaveLength(1);
});
it("keeps the previous history and playback connection usable before library consent", async () => {
  const store = memory();
  await store.put(
    "grant",
    JSON.stringify({
      clientId: "app",
      accountId: "owner",
      access: "access",
      refresh: "refresh",
      expires: 1,
      scope: "user-read-playback-state user-read-recently-played",
    }),
  );
  expect((await historySession(store))?.library).toBe(false);
  expect((await playbackSession(store)).clientId).toBe("app");
});
