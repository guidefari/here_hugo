import { expect, it } from "vitest";
import { mergeLog, recentFeed } from "./recent-feed";
import { feedRow } from "./ListeningParts";
import type { RecentEntry, RecentRow } from "./recent-feed";

const until = new Date(2026, 11, 18, 20).getTime();
const at = (hour: number, day = 18, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
const play = (playedAt: number, id: string) => ({
  playedAt,
  uri: `spotify:track:${id}`,
  title: `Track ${id}`,
  artist: "Artist",
  album: "Album",
});
const song = (id: string) => ({
  id,
  title: `Song ${id}`,
  artist: "Artist",
  album: "Album",
  artwork: null,
  url: `https://music.apple.com/za/song/${id}`,
});
const seen = (
  observedAt: number,
  checkedAt: number,
  reason: "baseline" | "advanced" | "gap" | "uncertain",
  songs: Array<ReturnType<typeof song>>,
) => ({ kind: "observation" as const, observedAt, checkedAt, reason, songs });
const outline = (rows: ReadonlyArray<RecentRow>) =>
  rows.map((row) => (row.type === "heading" ? `# ${row.label}` : row.title));
const base = (recent: Array<ReturnType<typeof play>>) => ({
  until,
  recent,
  nextCursor: null,
  health: { lastSuccessAt: until, coverageWarningAt: null },
  artwork: {},
});

it("places newly seen Apple songs among timed plays without giving them a play time", () => {
  const rows = mergeLog({
    plays: [play(at(19), "a"), play(at(15), "b")],
    artwork: {},
    observations: [
      seen(at(17, 18, 1), at(17, 18, 3), "advanced", [song("1")]),
      seen(at(16), at(17), "advanced", [song("0")]),
    ],
    now: until,
    from: null,
  });
  expect(outline(rows)).toEqual(["# Today", "Track a", "Song 1", "Song 0", "Track b"]);
  const apple = rows.find(
    (row): row is RecentEntry => row.type === "play" && row.title === "Song 1",
  );
  expect(apple?.playedAt).toBeNull();
  expect(apple?.seen).toEqual({ after: at(17), at: at(17, 18, 1) });
});

it("groups a large Apple batch under one note instead of timing each song", () => {
  const rows = mergeLog({
    plays: [play(at(19), "a")],
    artwork: {},
    observations: [seen(at(3), at(3), "advanced", [song("1"), song("2"), song("3")])],
    now: until,
    from: null,
  });
  expect(outline(rows)).toEqual([
    "# Today",
    "Track a",
    "# Showed up together on Apple Music",
    "Song 1",
    "Song 2",
    "Song 3",
  ]);
  const batch = rows.filter((row): row is RecentEntry => row.type === "play" && row.batch !== null);
  expect(batch).toHaveLength(3);
});

it("lists songs from uncertain snapshots once, after the day, minus songs already placed", () => {
  const rows = mergeLog({
    plays: [play(at(19), "a")],
    artwork: {},
    observations: [
      seen(at(12), at(12), "gap", [song("1"), song("2"), song("2")]),
      seen(at(13), at(13), "advanced", [song("1")]),
    ],
    now: until,
    from: null,
  });
  expect(outline(rows)).toEqual([
    "# Today",
    "Track a",
    "Song 1",
    "# Also on Apple Music",
    "Song 2",
  ]);
  const loose = rows.at(-1);
  expect(loose).toMatchObject({ source: "apple", playedAt: null, seen: null });
});

it("ignores Apple snapshots older than the loaded plays while more pages exist", () => {
  const rows = mergeLog({
    plays: [play(at(19), "a")],
    artwork: {},
    observations: [seen(at(9), at(9), "advanced", [song("1")])],
    now: until,
    from: at(18),
  });
  expect(outline(rows)).toEqual(["# Today", "Track a"]);
});

it("groups timed plays by day, drops repeats and preserves Last.fm attribution", () => {
  const rows = recentFeed(
    base([
      play(at(19), "a"),
      play(at(19), "a"),
      { ...play(at(17), "b"), uri: "lastfm:test" },
      play(at(9, 17), "c"),
    ]),
  );
  expect(outline(rows)).toEqual(["# Today", "Track a", "Track b", "# Yesterday", "Track c"]);
  expect(rows[2]).toMatchObject({ source: "lastfm", href: null });
});

it("labels a Bandcamp play and opens its release page", () => {
  const url = "https://artfeynman.bandcamp.com/track/the-shape-youre-in";
  const heard = { ...play(at(19), "a"), uri: "bandcamp:track:3899650420", url };
  const rows = recentFeed(base([heard]));
  expect(rows[1]).toMatchObject({ source: "bandcamp", href: url });
});

it("reuses album artwork for plays from the same release", () => {
  const rows = mergeLog({
    plays: [play(at(19), "a"), play(at(18), "b")],
    artwork: { "spotify:track:b": "https://i.scdn.co/image/" + "a".repeat(40) },
    observations: [],
    now: until,
    from: null,
  });
  const art = rows.filter((row): row is RecentEntry => row.type === "play").map((row) => row.art);
  expect(art[0]).toBe(art[1]);
  expect(art[0]).not.toBeNull();
});

it("lends a Last.fm play the cover of the same album on Spotify", () => {
  const id = "0".repeat(22);
  const rows = mergeLog({
    plays: [play(at(19), id), { ...play(at(18), "b"), uri: "lastfm:test" }],
    artwork: {},
    observations: [],
    now: until,
    from: null,
  });
  expect(rows.at(-1)).toMatchObject({
    source: "lastfm",
    art: `/api/covers/spotify/track/${id}?size=300`,
  });
});

const spotifyId = (n: number) => String(n).padStart(22, "0");
const linked = {
  ...play(at(19), spotifyId(1)),
  artist: "Artist, Guest",
  artistRefs: [
    { service: "spotify" as const, id: spotifyId(50), name: "Artist" },
    { service: "spotify" as const, id: spotifyId(51), name: "Guest" },
  ],
  albumRef: { service: "spotify" as const, id: spotifyId(90) },
};

it("forwards proven refs to rows and links the credit and album without touching the title link", () => {
  const rows = recentFeed(base([linked]));
  const entry = rows.find((row): row is RecentEntry => row.type === "play");
  if (!entry) {
    throw Error("Missing entry");
  }
  expect(entry.artistRefs).toEqual(linked.artistRefs);
  expect(entry.albumRef).toEqual(linked.albumRef);
  const input = feedRow(entry, "recent-0", []);
  expect(input.href).toBe(`https://open.spotify.com/track/${spotifyId(1)}`);
  expect(input.artistRefs).toEqual(linked.artistRefs);
  expect(input.releaseHref).toBe(`#/album?service=spotify&id=${spotifyId(90)}`);
});

it("keeps plain text when refs are absent or malformed", () => {
  const { artistRefs, albumRef, ...plain } = linked;
  expect(artistRefs).toHaveLength(2);
  expect(albumRef.service).toBe("spotify");
  const entry = recentFeed(base([plain])).find((row): row is RecentEntry => row.type === "play");
  if (!entry) {
    throw Error("Missing entry");
  }
  expect(entry.artistRefs).toBeUndefined();
  expect(entry.albumRef).toBeUndefined();
  const input = feedRow(entry, "recent-0", []);
  expect(input.releaseHref).toBeNull();
  expect(
    feedRow({ ...entry, albumRef: { service: "spotify", id: "../bad" } }, "x", []).releaseHref,
  ).toBeNull();
});

it("holds a day's loose Apple songs while earlier plays from that day are still to load", () => {
  const page = {
    ...base([play(at(19), "a"), play(at(15), "b")]),
    nextCursor: "earlier",
  };
  const observations = [seen(at(18), at(18), "uncertain", [song("1")])];
  expect(outline(recentFeed(page, observations, { paging: true }))).toEqual([
    "# Today",
    "Track a",
    "Track b",
  ]);
  expect(outline(recentFeed(page, observations))).toContain("Song 1");
  expect(
    outline(recentFeed({ ...page, nextCursor: null }, observations, { paging: true })),
  ).toContain("Song 1");
});
