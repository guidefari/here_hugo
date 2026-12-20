import { expect, it } from "vitest";
import { recentFeed } from "./recent-feed";
import type { RecentEntry } from "./recent-feed";

const until = new Date(2026, 11, 18, 20).getTime();
const at = (hour: number, day = 18) => new Date(2026, 11, day, hour).getTime();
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
const base = (recent: Array<ReturnType<typeof play>>) => ({
  until,
  recent,
  nextCursor: null,
  health: { lastSuccessAt: until, coverageWarningAt: null },
  artwork: {},
});
const page = (input: {
  apple?: Array<ReturnType<typeof song>>;
  recent: Array<ReturnType<typeof play>>;
}) =>
  input.apple
    ? { ...base(input.recent), apple: { checkedAt: until, songs: input.apple } }
    : base(input.recent);

it("pairs plays by position while keeping each service in order without dating Apple songs", () => {
  const rows = recentFeed(
    page({
      apple: [song("2"), song("1"), song("2")],
      recent: [play(at(19), "a"), play(at(9, 17), "b")],
    }),
  );
  expect(rows.map((row) => (row.type === "heading" ? `# ${row.label}` : row.title))).toEqual([
    "# Recent mix",
    "Track a",
    "Song 2",
    "Track b",
    "Song 1",
    "Song 2",
  ]);
  const apple = rows.filter(
    (row): row is RecentEntry => row.type === "play" && row.source === "apple",
  );
  expect(apple.every((row) => row.playedAt === null)).toBe(true);
  expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
});

it("resumes day headings after the mix and preserves Last.fm attribution", () => {
  const rows = recentFeed(
    page({
      apple: [song("1")],
      recent: [play(at(19), "a"), { ...play(at(17), "b"), uri: "lastfm:test" }],
    }),
  );
  expect(rows[3]).toMatchObject({ type: "heading", label: "Today" });
  expect(rows[4]).toMatchObject({ source: "lastfm", href: null });
});

it("drops repeated Spotify plays after pages are merged", () => {
  const rows = recentFeed(
    page({ recent: [play(at(19), "a"), play(at(19), "a"), play(at(18), "b")] }),
  );
  expect(rows.filter((row) => row.type === "play")).toHaveLength(2);
  expect(rows[0]).toMatchObject({ type: "heading", label: "Today" });
});
