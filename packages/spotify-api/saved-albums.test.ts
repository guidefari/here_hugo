import { describe, expect, it } from "vitest";
import { Schema } from "effect";
import { savedAlbumsKey, SavedAlbumsSnapshot, syncSavedAlbums } from "./saved-albums";
import type { SavedAlbumsPage } from "./saved-albums";

const id = (n: number) => String(n).padStart(22, "0");
const artistId = (n: number) => `A${String(n).padStart(21, "0")}`;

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

function makePage(
  items: ReadonlyArray<{ id: number; at: number; title?: string }>,
  offset: number,
): SavedAlbumsPage {
  const slice = items.slice(offset, offset + 50);
  return {
    total: items.length,
    offset,
    next: offset + slice.length < items.length ? `next:${offset + slice.length}` : null,
    items: slice.map((item) => ({
      added_at: new Date(item.at).toISOString(),
      album: {
        id: id(item.id),
        name: item.title ?? `Album ${item.id}`,
        total_tracks: 10,
        artists: [{ id: artistId(item.id), name: `Artist ${item.id}` }],
        images: [{ url: `https://i.scdn.co/image/large${item.id}` }],
      },
    })),
  };
}

describe("syncSavedAlbums", () => {
  it("stages large initial scans and publishes once complete", async () => {
    const store = storage();
    const decode = Schema.decodeUnknownSync(Schema.fromJsonString(SavedAlbumsSnapshot));
    const all = Array.from({ length: 160 }, (_, index) => ({
      id: 200 - index,
      at: Date.UTC(2026, 11, 1) - index * 60_000,
    }));

    expect(await syncSavedAlbums(store, 1000, async (offset) => makePage(all, offset))).toBe(
      "staged",
    );
    const partial = decode(await store.get(savedAlbumsKey));
    expect(partial.completed).toBe(0);
    expect(partial.albums).toHaveLength(150);

    expect(await syncSavedAlbums(store, 2000, async (offset) => makePage(all, offset))).toBe(
      "published",
    );
    const complete = decode(await store.get(savedAlbumsKey));
    expect(complete.completed).toBe(2000);
    expect(complete.albums).toHaveLength(160);
    expect(complete.albums[0]?.albumId).toBe(id(200));
  });

  it("incrementally merges newly saved albums without rescanning everything", async () => {
    const store = storage();
    const decode = Schema.decodeUnknownSync(Schema.fromJsonString(SavedAlbumsSnapshot));
    const base = Array.from({ length: 80 }, (_, index) => ({
      id: 80 - index,
      at: Date.UTC(2026, 11, 1) - index * 60_000,
    }));
    expect(await syncSavedAlbums(store, 1000, async (offset) => makePage(base, offset))).toBe(
      "published",
    );

    const updated = [{ id: 99, at: Date.UTC(2026, 11, 10), title: "Brand New" }, ...base];
    const offsets: Array<number> = [];
    expect(
      await syncSavedAlbums(store, 2000, async (offset) => {
        offsets.push(offset);
        return makePage(updated, offset);
      }),
    ).toBe("polled");
    expect(offsets).toEqual([0]);
    const snap = decode(await store.get(savedAlbumsKey));
    expect(snap.albums).toHaveLength(81);
    expect(snap.albums[0]?.title).toBe("Brand New");
  });
});
