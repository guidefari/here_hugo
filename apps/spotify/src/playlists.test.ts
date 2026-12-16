import { expect, it } from "vitest";
import { Catalogue, genreNames, moodNames, publicInitial, selectPlaylists } from "./playlists";
import source from "./playlist-catalog.json";
import { Schema } from "effect";
const catalogue = Schema.decodeUnknownSync(Catalogue)(source);

it("publishes a complete, deduplicated snapshot with safe links and no track samples", () => {
  expect(catalogue.playlists).toHaveLength(525);
  expect(new Set(catalogue.playlists.map((p) => p.id)).size).toBe(525);
  expect(catalogue.playlists.filter((p) => p.own)).toHaveLength(392);
  expect(catalogue.playlists.some((p) => p.id === "5vhNkJdvdPCs7GhLZDJ7R5")).toBe(true);
  for (const p of catalogue.playlists) {
    expect(p.url).toBe(`https://open.spotify.com/playlist/${p.id}`);
    expect(p).not.toHaveProperty("samples");
    if (p.artwork) {
      const u = new URL(p.artwork);
      expect(u.protocol).toBe("https:");
      expect([
        "i.scdn.co",
        "mosaic.scdn.co",
        "image-cdn-ak.spotifycdn.com",
        "image-cdn-fa.spotifycdn.com",
      ]).toContain(u.hostname);
    }
    if (p.genre) {
      expect(Object.keys(genreNames)).toContain(p.genre);
    }
    if (p.mood) {
      expect(Object.keys(moodNames)).toContain(p.mood);
    }
  }
});
it("combines search, mood, genre and ownership filters", () => {
  const result = selectPlaylists(catalogue.playlists, {
    ...publicInitial,
    owner: "mine",
    genre: "ambient",
    mood: "unwind",
  });
  expect(result.length).toBeGreaterThan(0);
  expect(result.every((p) => p.own && p.genre === "ambient" && p.mood === "unwind")).toBe(true);
  const search = selectPlaylists(catalogue.playlists, { ...publicInitial, q: "  AMBIENT  " });
  expect(search.length).toBeGreaterThan(0);
  expect(
    selectPlaylists(catalogue.playlists, { ...publicInitial, q: "nothing-matches-this-xyz" }),
  ).toEqual([]);
});
it("keeps mixed or uncertain playlists discoverable", () => {
  const unknown = selectPlaylists(catalogue.playlists, { ...publicInitial, genre: "untagged" });
  expect(unknown.length).toBeGreaterThan(0);
  expect(unknown.every((p) => !p.genre)).toBe(true);
  expect(
    selectPlaylists(catalogue.playlists, { ...publicInitial, owner: "followed" }),
  ).toHaveLength(133);
});
