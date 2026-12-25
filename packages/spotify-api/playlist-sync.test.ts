import { Schema } from "effect";
import { expect, it } from "vitest";
import { Catalogue } from "../../apps/spotify/src/playlists";
import { syncPlaylists } from "./playlist-sync";
import type { PlaylistPage } from "./playlist-sync";

const id = (letter: string) => letter.repeat(22);
const now = Date.UTC(2026, 11, 25);
const shelf = (letter: string) => ({
  id: id(letter),
  title: `Old ${letter}`,
  description: "kept",
  owner: "Guide Fari",
  own: true,
  artwork: null,
  tracks: 3,
  url: `https://open.spotify.com/playlist/${id(letter)}`,
});
const item = (letter: string, visible = true) => ({
  id: id(letter),
  name: `New ${letter}`,
  description: null,
  public: visible,
  owner: { id: "me", display_name: "Guide Fari" },
  images: null,
  items: { total: 4 },
});
const pages =
  (...groups: ReadonlyArray<PlaylistPage["items"]>) =>
  async (offset: number): Promise<PlaylistPage> => {
    const total = groups.reduce((sum, group) => sum + group.length, 0);
    let seen = 0;
    for (const items of groups) {
      if (seen === offset) {
        return { total, items, next: seen + items.length < total ? "more" : null };
      }
      seen += items.length;
    }
    throw new Error("unexpected offset");
  };
function fixture(hidden: ReadonlyArray<string> | null = [id("h")]) {
  const entries = new Map([
    [
      "catalogue:public",
      JSON.stringify({
        capturedAt: "2026-12-16T00:00:00.000Z",
        model: "m",
        playlists: [{ ...shelf("a"), mood: "focus" }, shelf("b")],
      }),
    ],
    [
      "catalogue:enrichment",
      JSON.stringify({
        sourceCapturedAt: "2026-12-16T00:00:00.000Z",
        version: 1,
        taxonomyVersion: 1,
        generatedAt: "2026-12-17T00:00:00.000Z",
        attribution: "credit",
        license: "https://creativecommons.org/publicdomain/zero/1.0/",
        playlists: {
          [id("a")]: {
            status: "tagged",
            sounds: [],
            observedTracks: 1,
            matchedSamples: 1,
            nextAction: "review-associations",
          },
        },
      }),
    ],
  ]);
  if (hidden) {
    entries.set("catalogue:hidden", JSON.stringify(hidden));
  }
  const store = {
    get: async (key: string) => entries.get(key) ?? null,
    put: async (key: string, value: string) => {
      entries.set(key, value);
    },
  };
  const published = () =>
    Schema.decodeUnknownSync(Schema.fromJsonString(Catalogue))(entries.get("catalogue:public"));
  return { store, published };
}
const input = { now, accountId: "me" };

it("adds new public playlists first, keeps tags and never exposes hidden or private ones", async () => {
  const f = fixture();
  const read = pages([item("c"), item("a"), null], [item("b"), item("h"), item("p", false)]);
  expect(await syncPlaylists(f.store, input, read)).toBe("published");
  const { playlists, capturedAt, attribution } = f.published();
  expect(playlists.map((p) => p.id)).toEqual([id("c"), id("a"), id("b")]);
  expect(playlists[1]).toMatchObject({
    title: "New a",
    description: "kept",
    tracks: 4,
    mood: "focus",
    tagStatus: "tagged",
  });
  expect(capturedAt).toBe("2026-12-25T00:00:00.000Z");
  expect(attribution).toBe("credit");
  expect(await syncPlaylists(f.store, { ...input, now: now + 60_000 }, read)).toBe("unchanged");
});

it.each([
  ["there is no hidden list", null, pages([item("a"), item("b")])],
  ["the listing shrinks sharply", [], pages([item("a")])],
  ["a page is missing", [], async () => ({ total: 5, items: [item("a")], next: null })],
])("keeps the last good shelf when %s", async (_, hidden, read) => {
  const f = fixture(hidden);
  const before = f.published();
  await expect(syncPlaylists(f.store, input, read)).rejects.toThrow();
  expect(f.published()).toEqual(before);
});
