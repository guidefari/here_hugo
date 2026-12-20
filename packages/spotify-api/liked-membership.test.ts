import { Schema } from "effect";
import { expect, it } from "vitest";
import { reconcileLikedMembership } from "./liked-membership";
import { LikedSnapshot, LikedTrack } from "./liked-metadata";
import { visibleListening } from "./listening";
import { savedInitial } from "./saved-library";
import type { Store } from "./token-store";

const key = "spotify:likes:v1";
const progressKey = `${key}:membership`;
const interval = 900_000;
const id = (i: number) => String(i).padStart(22, "0");
const track = (i: number) =>
  LikedTrack.make({
    trackId: id(i),
    savedAt: 100 + i,
    title: `Song ${i}`,
    artist: "Artist",
    album: "Album",
    albumId: id(900),
    durationMs: 180_000,
    isrc: "USQE92100257",
  });
const snapshot = (tracks: ReadonlyArray<typeof LikedTrack.Type>) =>
  LikedSnapshot.make({ checked: 17, completed: 11, tracks });
const decodeSnapshot = Schema.decodeUnknownSync(Schema.fromJsonString(LikedSnapshot));
const decodeProgress = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Struct({ next: Schema.Int, after: Schema.NullOr(Schema.String) })),
);

function memory(initial: ReadonlyArray<typeof LikedTrack.Type> = []) {
  const data = new Map([[key, JSON.stringify(snapshot(initial))]]);
  const writes: Array<{ key: string; options: { expirationTtl: number } | undefined }> = [];
  const store: Store = {
    get: async (key) => data.get(key) ?? null,
    put: async (key, value, options) => {
      writes.push({ key, options });
      data.set(key, value);
    },
  };
  return {
    store,
    data,
    writes,
    snapshot: () => decodeSnapshot(data.get(key)),
    progress: () => decodeProgress(data.get(progressKey)),
  };
}

it("caps membership reads at 40 and rotates lexicographically without wrapping a partial batch", async () => {
  const state = memory(Array.from({ length: 85 }, (_, i) => track(84 - i)));
  const batches: Array<ReadonlyArray<string>> = [];
  const read = async (ids: ReadonlyArray<string>) => {
    batches.push(ids);
    return ids.map(() => true);
  };
  for (let batch = 0; batch < 3; batch++) {
    expect(await reconcileLikedMembership(state.store, batch * interval, read)).toEqual({
      status: "checked",
      checked: batch === 2 ? 5 : 40,
      removed: 0,
      cycleComplete: batch === 2,
    });
  }
  expect(batches).toEqual([
    Array.from({ length: 40 }, (_, i) => id(i)),
    Array.from({ length: 40 }, (_, i) => id(i + 40)),
    Array.from({ length: 5 }, (_, i) => id(i + 80)),
  ]);
  expect(state.progress()).toEqual({ next: 3 * interval, after: null });
  await reconcileLikedMembership(state.store, 3 * interval, read);
  expect(batches[3]).toEqual(batches[0]);
  expect(state.writes.every((write) => write.key === progressKey && !write.options)).toBe(true);
  expect(state.snapshot()).toEqual(snapshot(Array.from({ length: 85 }, (_, i) => track(84 - i))));
});

it("skips before the next due time without reading the primary, calling the provider or writing", async () => {
  const state = memory([track(0)]);
  state.data.set(progressKey, JSON.stringify({ next: interval, after: id(0) }));
  state.data.set(key, "invalid primary");
  const result = await reconcileLikedMembership(state.store, interval - 1, async () => {
    throw new Error("Provider must not be called");
  });
  expect(result).toEqual({ status: "idle" });
  expect(state.writes).toEqual([]);
});

it.each([
  new Error("Provider unavailable"),
  { _tag: "SpotifyRateLimitError", status: 429, retryAfter: 172_800 },
])(
  "does not seed or advance progress on provider failure, including long 429 cooldowns: %j",
  async (failure) => {
    const state = memory(Array.from({ length: 45 }, (_, i) => track(i)));
    const fail = async (): Promise<ReadonlyArray<boolean>> => {
      throw failure;
    };
    await expect(reconcileLikedMembership(state.store, 0, fail)).rejects.toBe(failure);
    expect(state.data.has(progressKey)).toBe(false);
    expect(state.writes).toEqual([]);
    await reconcileLikedMembership(state.store, 0, async (ids) => ids.map(() => true));
    const saved = state.data.get(progressKey);
    const writes = state.writes.length;
    await expect(reconcileLikedMembership(state.store, 2 * interval, fail)).rejects.toBe(failure);
    expect(state.data.get(progressKey)).toBe(saved);
    expect(state.writes).toHaveLength(writes);
    const batches: Array<ReadonlyArray<string>> = [];
    await reconcileLikedMembership(state.store, 172_800_000, async (ids) => {
      batches.push(ids);
      return ids.map(() => true);
    });
    expect(batches).toEqual([Array.from({ length: 5 }, (_, i) => id(i + 40))]);
  },
);

it.each(["[false,null]", "[false,1]", '[false,"true"]', "[false]", "[false,true,true]", "{}"])(
  "rejects malformed membership data without partial removal or progress: %s",
  async (raw) => {
    const state = memory([track(0), track(1)]);
    const before = state.data.get(key);
    const response: unknown = JSON.parse(raw);
    const malformedProvider = new Proxy(async () => [true, true], {
      apply: () => Promise.resolve(response),
    });
    await expect(reconcileLikedMembership(state.store, 0, malformedProvider)).rejects.toBeDefined();
    expect(state.data.get(key)).toBe(before);
    expect(state.data.has(progressKey)).toBe(false);
    expect(state.writes).toEqual([]);
  },
);

it.each([
  { location: key, value: "not json" },
  { location: key, value: "{}" },
  { location: key, value: JSON.stringify(snapshot([track(0), track(0)])) },
  { location: progressKey, value: "not json" },
  { location: progressKey, value: '{"next":0,"after":"invalid-id"}' },
  { location: progressKey, value: '{"next":"0","after":null}' },
])("fails closed on invalid stored data: $location $value", async ({ location, value }) => {
  const state = memory([track(0)]);
  state.data.set(location, value);
  let calls = 0;
  await expect(
    reconcileLikedMembership(state.store, 0, async () => {
      calls++;
      return [true];
    }),
  ).rejects.toBeDefined();
  expect(calls).toBe(0);
  expect(state.writes).toEqual([]);
});

it("merges removals into the latest snapshot, preserving head additions, metadata and scan timestamps", async () => {
  const state = memory([track(0), track(1)]);
  const enriched = { ...track(1), title: "New title", durationMs: 240_000 };
  const latest = { checked: 900, completed: 800, tracks: [track(2), enriched, track(0)] };
  const result = await reconcileLikedMembership(state.store, 1000, async (ids) => {
    expect(ids).toEqual([id(0), id(1)]);
    state.data.set(key, JSON.stringify(latest));
    return [false, true];
  });
  expect(result).toEqual({ status: "checked", removed: 1, checked: 2, cycleComplete: true });
  expect(state.snapshot()).toEqual({ ...latest, tracks: [track(2), enriched] });
  expect(state.progress()).toEqual({ next: interval + 1000, after: null });
});

it("preserves a concurrently re-liked version of the same track", async () => {
  const state = memory([track(0), track(1)]);
  const reliked = { ...track(0), savedAt: 10_000 };
  const result = await reconcileLikedMembership(state.store, 0, async () => {
    state.data.set(key, JSON.stringify(snapshot([reliked, track(1)])));
    return [false, false];
  });
  expect(result).toEqual({ status: "checked", removed: 1, checked: 2, cycleComplete: true });
  expect(state.snapshot()).toEqual(snapshot([reliked]));
});

it("keeps a stable ID cursor after removals and checks newly inserted lower IDs next cycle", async () => {
  const state = memory(Array.from({ length: 45 }, (_, i) => track(i + 10)));
  await reconcileLikedMembership(state.store, 0, async (ids) => ids.map(() => false));
  expect(state.progress()).toEqual({ next: interval, after: id(49) });
  state.data.set(key, JSON.stringify(snapshot([track(0), ...state.snapshot().tracks])));
  const batches: Array<ReadonlyArray<string>> = [];
  const read = async (ids: ReadonlyArray<string>) => {
    batches.push(ids);
    return ids.map(() => true);
  };
  expect(await reconcileLikedMembership(state.store, interval, read)).toEqual({
    status: "checked",
    checked: 5,
    removed: 0,
    cycleComplete: true,
  });
  await reconcileLikedMembership(state.store, 2 * interval, read);
  expect(batches).toEqual([
    Array.from({ length: 5 }, (_, i) => id(50 + i)),
    [id(0), ...Array.from({ length: 5 }, (_, i) => id(50 + i))],
  ]);
});

it.each(["not json", JSON.stringify(snapshot([track(0), track(0)]))])(
  "does not write or advance when the primary becomes invalid during the request: %s",
  async (raw) => {
    const state = memory([track(0)]);
    await expect(
      reconcileLikedMembership(state.store, 0, async () => {
        state.data.set(key, raw);
        return [false];
      }),
    ).rejects.toBeDefined();
    expect(state.writes).toEqual([]);
    expect(state.data.has(progressKey)).toBe(false);
  },
);

it("does not recreate a snapshot deleted while the request is pending", async () => {
  const state = memory([track(0)]);
  await expect(
    reconcileLikedMembership(state.store, 0, async () => {
      state.data.delete(key);
      return [false];
    }),
  ).rejects.toBeDefined();
  expect(state.writes).toEqual([]);
});

it("does not advance progress when persisting a removal fails", async () => {
  const state = memory([track(0)]);
  const before = state.data.get(key);
  const store: Store = {
    get: state.store.get,
    put: async (name, value, options) => {
      if (name === key) {
        throw new Error("Storage unavailable");
      }
      await state.store.put(name, value, options);
    },
  };
  await expect(reconcileLikedMembership(store, 0, async () => [false])).rejects.toBeDefined();
  expect(state.data.get(key)).toBe(before);
  expect(state.data.has(progressKey)).toBe(false);
  expect(state.writes).toEqual([]);
});

it("completes an empty library without a provider call or a primary write", async () => {
  const state = memory();
  expect(
    await reconcileLikedMembership(state.store, 0, async () => {
      throw new Error("Provider must not be called");
    }),
  ).toEqual({ status: "checked", removed: 0, checked: 0, cycleComplete: true });
  expect(state.progress()).toEqual({ next: interval, after: null });
  expect(state.writes).toEqual([{ key: progressKey, options: undefined }]);
  expect(state.snapshot()).toEqual(snapshot([]));
});

it("wraps only when no IDs remain beyond a cursor removed by discovery", async () => {
  const state = memory([track(0), track(1)]);
  state.data.set(progressKey, JSON.stringify({ next: 0, after: id(90) }));
  const batches: Array<ReadonlyArray<string>> = [];
  await reconcileLikedMembership(state.store, 0, async (ids) => {
    batches.push(ids);
    return ids.map(() => true);
  });
  expect(batches).toEqual([[id(0), id(1)]]);
  expect(state.progress()).toEqual({ next: interval, after: null });
});

it("removes confirmed unlikes from archive browsing without claiming a full metadata scan", async () => {
  const { liveLikes } = await import("./liked-songs");
  const state = memory([track(0), track(1)]);
  expect((await liveLikes(state.store, savedInitial, null, visibleListening))?.items).toHaveLength(
    2,
  );
  await reconcileLikedMembership(state.store, interval, async () => [false, true]);
  const archive = await liveLikes(state.store, savedInitial, null, visibleListening);
  expect(archive?.items.map((item) => item.title)).toEqual(["Song 1"]);
  expect(state.snapshot()).toEqual(snapshot([track(1)]));
  expect(state.snapshot().completed).toBe(11);
  expect(state.snapshot().checked).toBe(17);
});
