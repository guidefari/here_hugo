import { describe, expect, it } from "vitest";
import { visibleListening } from "../../../packages/spotify-api/listening";
import { buildRecentlySaved } from "./recently-saved";
import type { RecentlySavedInput } from "./recently-saved";

const day = 86_400_000;
const now = Date.UTC(2026, 11, 25, 12, 0, 0);
const tid = (n: number) => `T${String(n).padStart(21, "0")}`;
const aid = (n: number) => `L${String(n).padStart(21, "0")}`;
const arid = (n: number) => `R${String(n).padStart(21, "0")}`;

function baseInput(overrides: Partial<RecentlySavedInput> = {}): RecentlySavedInput {
  return {
    now,
    hidden: visibleListening,
    likes: [],
    savedAlbums: [],
    artistCredits: null,
    appleAlbums: [],
    appleTracks: [],
    appleArtists: [],
    datedEntries: [],
    plays: [],
    ...overrides,
  };
}

describe("buildRecentlySaved", () => {
  it("includes single-track likes, weights full albums and multi-track saves higher, and nudges unplayed items", () => {
    const page = buildRecentlySaved(
      baseInput({
        likes: [
          // Single-track like 2 days ago, played 5 times
          {
            trackId: tid(1),
            albumId: aid(1),
            title: "One Song",
            artist: "Single Artist",
            album: "Single Album",
            savedAt: now - 2 * day,
          },
          // 4-track save 3 days ago, unplayed
          ...Array.from({ length: 4 }, (_, i) => ({
            trackId: tid(10 + i),
            albumId: aid(2),
            title: `Deep ${i}`,
            artist: "Deep Artist",
            album: "Deep Record",
            savedAt: now - 3 * day + i * 1000,
          })),
          // Older save on Deep Record before window? No, all new.
        ],
        savedAlbums: [
          // Full album saved 3 days ago, 0 plays since
          {
            albumId: aid(3),
            title: "Full Album",
            artist: "Album Artist",
            artists: [{ id: arid(3), name: "Album Artist" }],
            totalTracks: 10,
            image: "https://i.scdn.co/image/ab67616d00001e02aaaaaaaaaaaaaaaaaaaaaaaa",
            savedAt: now - 3 * day,
          },
          // Full album saved 3 days ago, already played 10 times since
          {
            albumId: aid(4),
            title: "Played Album",
            artist: "Played Artist",
            artists: [{ id: arid(4), name: "Played Artist" }],
            totalTracks: 10,
            image: null,
            savedAt: now - 3 * day,
          },
        ],
        plays: [
          ...Array.from({ length: 5 }, (_, i) => ({
            playedAt: now - day + i * 60_000,
            uri: `spotify:track:${tid(1)}`,
            artist: "Single Artist",
            album: "Single Album",
          })),
          ...Array.from({ length: 10 }, (_, i) => ({
            playedAt: now - day + i * 60_000,
            uri: `spotify:track:${tid(99)}`,
            artist: "Played Artist",
            album: "Played Album",
          })),
        ],
      }),
    );

    expect(page.albums.map((a) => a.title)).toEqual([
      "Deep Record",
      "Full Album",
      "Played Album",
      "Single Album",
    ]);
    expect(page.albums.find((a) => a.title === "Single Album")?.recentSongs).toBe(1);
    expect(page.albums.find((a) => a.title === "Full Album")?.savedAlbum).toBe(true);
    expect(page.albums.find((a) => a.title === "Full Album")?.playsSince).toBe(0);
    expect(page.albums.find((a) => a.title === "Played Album")?.playsSince).toBe(10);
  });

  it("merges cross-service albums, keeps Apple seenAt honest, and ignores undated baseline entries", () => {
    const page = buildRecentlySaved(
      baseInput({
        likes: [
          {
            trackId: tid(1),
            albumId: aid(1),
            title: "Track A",
            artist: "Shared Band",
            album: "Shared Album",
            savedAt: now - 5 * day,
          },
        ],
        appleAlbums: [
          // Matches Spotify album -> merges into one entry
          {
            title: "Shared Album",
            artist: "Shared Band",
            album: "Shared Album",
            url: "https://music.apple.com/za/album/1001",
            savedAt: null,
            seenAt: now - 2 * day,
            image: "https://is1-ssl.mzstatic.com/image/thumb/a/240x240.jpg",
            isrc: null,
            durationMs: null,
          },
          // Apple-only newly seen album
          {
            title: "Apple Only",
            artist: "Apple Artist",
            album: "Apple Only",
            url: "https://music.apple.com/za/album/1002",
            savedAt: null,
            seenAt: now - day,
            image: "https://is1-ssl.mzstatic.com/image/thumb/b/240x240.jpg",
            isrc: null,
            durationMs: null,
          },
          // Baseline undated item -> must be excluded
          {
            title: "Old Baseline",
            artist: "Old Artist",
            album: "Old Baseline",
            url: "https://music.apple.com/za/album/1003",
            savedAt: null,
            image: null,
            isrc: null,
            durationMs: null,
          },
        ],
        datedEntries: [
          {
            service: "bandcamp",
            kind: "album",
            title: "Bandcamp Find",
            artist: "Indie Act",
            album: "Bandcamp Find",
            url: "https://indie.bandcamp.com/album/bandcamp-find",
            savedAt: now - 4 * day,
            seenAt: null,
          },
        ],
      }),
    );

    const shared = page.albums.find((a) => a.title === "Shared Album");
    expect(shared?.services).toEqual(["spotify", "apple_music"]);
    expect(shared?.savedAlbum).toBe(true);
    expect(shared?.dateKind).toBe("saved");
    expect(shared?.latestAt).toBe(now - 2 * day);

    const appleOnly = page.albums.find((a) => a.title === "Apple Only");
    expect(appleOnly?.services).toEqual(["apple_music"]);
    expect(appleOnly?.dateKind).toBe("seen");

    expect(page.albums.find((a) => a.title === "Old Baseline")).toBeUndefined();
    expect(page.albums.find((a) => a.title === "Bandcamp Find")?.services).toEqual(["bandcamp"]);
  });

  it("tracks first-time vs returning artists, excludes one-off guests, and respects hidden visibility", () => {
    const t1 = tid(1);
    const t2 = tid(2);
    const t3 = tid(3);
    const tOld = tid(4);
    const tHidden = tid(5);

    const page = buildRecentlySaved(
      baseInput({
        hidden: {
          tracks: [],
          artists: ["Hidden Artist"],
          albums: [],
        },
        artistCredits: {
          version: 1,
          capturedAt: now,
          tracks: {
            [t1]: [
              { id: arid(1), name: "Lead One" },
              { id: arid(2), name: "One Off Guest" },
              { id: arid(3), name: "Frequent Collab" },
            ],
            [t2]: [
              { id: arid(1), name: "Lead One" },
              { id: arid(3), name: "Frequent Collab" },
            ],
            [t3]: [{ id: arid(4), name: "Returning Act" }],
            [tOld]: [{ id: arid(4), name: "Returning Act" }],
            [tHidden]: [{ id: arid(5), name: "Hidden Artist" }],
          },
        },
        likes: [
          {
            trackId: t1,
            albumId: aid(1),
            title: "Song 1",
            artist: "Lead One, One Off Guest, Frequent Collab",
            album: "Album 1",
            savedAt: now - 2 * day,
          },
          {
            trackId: t2,
            albumId: aid(2),
            title: "Song 2",
            artist: "Lead One, Frequent Collab",
            album: "Album 2",
            savedAt: now - day,
          },
          {
            trackId: t3,
            albumId: aid(3),
            title: "Comeback",
            artist: "Returning Act",
            album: "New Era",
            savedAt: now - 3 * day,
          },
          {
            trackId: tOld,
            albumId: aid(4),
            title: "Old Track",
            artist: "Returning Act",
            album: "Old Era",
            savedAt: now - 400 * day,
          },
          {
            trackId: tHidden,
            albumId: aid(5),
            title: "Secret",
            artist: "Hidden Artist",
            album: "Secret Album",
            savedAt: now - day,
          },
        ],
      }),
    );

    const leadOne = page.artists.find((a) => a.name === "Lead One");
    expect(leadOne?.firstEver).toBe(true);
    expect(leadOne?.recentAlbums).toBe(2);
    expect(leadOne?.recentSongs).toBe(2);
    expect(leadOne?.artistRef).toEqual({ service: "spotify", id: arid(1), name: "Lead One" });

    expect(page.artists.find((a) => a.name === "One Off Guest")).toBeUndefined();
    expect(page.artists.find((a) => a.name === "Frequent Collab")?.recentSongs).toBe(2);

    const returning = page.artists.find((a) => a.name === "Returning Act");
    expect(returning?.firstEver).toBe(false);
    expect(returning?.previousSaveAt).toBe(now - 400 * day);

    expect(page.artists.find((a) => a.name === "Hidden Artist")).toBeUndefined();
    expect(page.albums.find((a) => a.title === "Secret Album")).toBeUndefined();
  });

  it("widens the window when fewer than 8 dated albums exist in the last 90 days", () => {
    const page = buildRecentlySaved(
      baseInput({
        likes: [
          {
            trackId: tid(1),
            albumId: aid(1),
            title: "Older Liked Song",
            artist: "Older Artist",
            album: "Older Album",
            savedAt: now - 150 * day,
          },
        ],
      }),
    );

    expect(page.windowDays).toBeGreaterThan(90);
    expect(page.albums).toHaveLength(1);
    expect(page.albums[0]?.title).toBe("Older Album");
  });

  it("uses the shared album artist across tracks with different guests", () => {
    const page = buildRecentlySaved(
      baseInput({
        likes: [
          {
            trackId: tid(1),
            albumId: aid(1),
            title: "Track 1",
            artist: "Moor Mother, Guest A",
            album: "Jazz Codes",
            savedAt: now - 2 * day,
          },
          {
            trackId: tid(2),
            albumId: aid(1),
            title: "Track 2",
            artist: "Moor Mother, Guest B, Guest C",
            album: "Jazz Codes",
            savedAt: now - day,
          },
        ],
      }),
    );

    expect(page.albums[0]?.artist).toBe("Moor Mother");
  });
});
