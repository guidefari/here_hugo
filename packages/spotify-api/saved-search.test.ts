import { expect, it } from "vitest";
import { Schema } from "effect";
import { savedSearch, savedTrackPage, searchSavedItems } from "./saved-search";
import { liveLikes } from "./liked-songs";
import { SavedCursor, SavedTrack, savedInitial } from "./saved-library";
import { visibleListening } from "./listening";

const song = { title: "Uthando", artist: "Sjava", album: "Isina Muva" };
const id = (n: number) => String(n).padStart(22, "0");
const decodeCursor = Schema.decodeUnknownSync(Schema.fromJsonString(SavedCursor));

it("links only valid known album IDs and keeps older saved-track rows usable", () => {
  const legacy = SavedTrack.make({ ...song, trackId: id(0), savedAt: 100 });
  const page = savedTrackPage(
    [
      { ...legacy, albumId: id(90), isrc: "PRIVATE", durationMs: 100 },
      { ...legacy, trackId: id(1), albumId: null },
      { ...legacy, trackId: id(2), albumId: "../private" },
      legacy,
    ],
    savedInitial,
    null,
    visibleListening,
  );
  expect(page.items.map((item) => item.albumRef)).toEqual([
    { service: "spotify", id: id(90) },
    undefined,
    undefined,
    undefined,
  ]);
  expect(JSON.stringify(page)).not.toMatch(/PRIVATE|isrc|durationMs/);
});

it.each(["sjava uthando", "UTHANDO SJAVA", "  sjava   uthando  ", "uthando muva sjava"])(
  "matches every term across title, artist and album: %s",
  (query) => {
    expect(savedSearch(query)(song)).not.toBeNull();
  },
);

it("normalizes Unicode accents and punctuation without changing the source metadata", () => {
  const item = { title: "Déjà-vu", artist: "Beyoncé & JAY-Z", album: "Été" };
  expect(savedSearch("BEYONCE deja vu ete")(item)).not.toBeNull();
  expect(savedSearch("jay—z")(item)).not.toBeNull();
  expect(savedSearch("beyonce missing")(item)).toBeNull();
  expect(savedSearch("...")(item)).toBeNull();
  expect(savedSearch("   ")(item)).toBe(0);
  expect(item.title).toBe("Déjà-vu");
  expect(savedSearch("東京")({ title: "東京", artist: "", album: "" })).toBe(0);
});

it("ranks exact phrases before exact words before partial words, with stable ties", () => {
  const items = [
    { ...song, title: "Uthando remix", artist: "Sjavane" },
    { ...song, title: "Uthando reprise" },
    song,
    { ...song, album: "Other edition" },
  ];
  expect(searchSavedItems(items, "uthando")).toEqual([song, items[3], items[0], items[1]]);
  expect(searchSavedItems(items, "sjava uthando")).toEqual([items[1], song, items[3], items[0]]);
  expect(searchSavedItems(items, "")).toEqual(items);
  expect(searchSavedItems(items, "not here")).toEqual([]);
});

it("searches all Spotify saves, ranks before paging and preserves hidden rows and metadata privacy", async () => {
  const tracks = Array.from({ length: 48 }, (_, n) => ({
    trackId: id(n),
    title: n < 24 ? "Uthando reprise" : "Uthando",
    artist: "Sjava",
    album: "Isina Muva",
    savedAt: 1000 - n,
    isrc: "PRIVATE",
    durationMs: 180_000,
  }));
  const store = {
    get: async () => JSON.stringify({ checked: 1, completed: 1, tracks }),
    put: async () => {
      throw new Error("Search must not write");
    },
  };
  const hidden = { ...visibleListening, tracks: [`spotify:track:${id(24)}`] };
  const filter = { ...savedInitial, q: "uthando" };
  const first = await liveLikes(store, filter, null, hidden);
  expect(first?.items).toHaveLength(20);
  expect(first?.items[0]?.url).toContain(id(25));
  expect(first?.items.every((item) => item.title === "Uthando")).toBe(true);
  const second = await liveLikes(store, filter, decodeCursor(first?.nextCursor), hidden);
  const third = await liveLikes(store, filter, decodeCursor(second?.nextCursor), hidden);
  const all = [...(first?.items ?? []), ...(second?.items ?? []), ...(third?.items ?? [])];
  expect(all).toHaveLength(47);
  expect(new Set(all.map((item) => item.url)).size).toBe(47);
  expect(third?.nextCursor).toBeNull();
  expect(JSON.stringify(all)).not.toMatch(/PRIVATE|isrc|durationMs/);
  const combined = await liveLikes(store, { ...savedInitial, q: "sjava uthando" }, null, hidden);
  expect(combined?.items).toHaveLength(20);
  const unmatched = await liveLikes(store, { ...savedInitial, q: "sjava missing" }, null, hidden);
  expect(unmatched?.items).toEqual([]);
  const legacy = await liveLikes(
    store,
    filter,
    { ...filter, after: { trackId: id(30), savedAt: tracks[30]?.savedAt ?? 0 } },
    hidden,
  );
  expect(legacy?.items).toHaveLength(17);
  expect(legacy?.items.every((item) => item.savedAt < 970)).toBe(true);
});
