import { expect, it } from "vitest";
import type { Atlas } from "../shared/atlas";
import { monthStarts } from "./history-summary";
import { queryAtlases } from "./history-query";

const track = (
  uri: string,
  title: string,
  artist: string,
  album: string,
): [string, string, string, string] => [uri, title, artist, album];

it("computes local months, filtered totals, ranked breakdowns and paginated events", () => {
  const starts = monthStarts("Africa/Johannesburg", 2025, 2026);
  const atlases: ReadonlyArray<Atlas> = [
    {
      tracks: [
        track("spotify:track:1", "Song One", "Artist A", "Album One"),
        track("spotify:track:2", "Song Two", "Artist B", "Album Two"),
      ],
      rows: [
        [Date.UTC(2026, 1, 28, 23), 0, 120_000, 0],
        [Date.UTC(2026, 1, 28, 21), 1, 60_000, 1],
        [Date.UTC(2025, 5, 1, 12), 0, 180_000, 0],
        [Date.UTC(2025, 5, 1, 11), 1, 4000, 1],
      ],
    },
  ];

  const all = queryAtlases(atlases, starts, {
    zone: "Africa/Johannesburg",
    period: 0,
    query: "",
    flag: 0,
    hours: false,
    group: "Artists",
    offset: 0,
    rankOffset: 0,
  });
  expect(all.plays).toBe(3);
  expect(all.ms).toBe(364_000);
  expect(all.measured).toBe(4);
  expect(all.skips).toBe(2);
  expect(all.totalEvents).toBe(4);
  expect(all.artists).toBe(2);
  expect(all.ranks.map((r) => [r.key, r.value])).toEqual([
    ["Artist A", 2],
    ["Artist B", 1],
  ]);
  expect(all.events.map((e) => e.track.title)).toEqual([
    "Song One",
    "Song Two",
    "Song One",
    "Song Two",
  ]);
  expect(new Map(all.months).get(2026 * 100 + 3)).toBe(1);
  expect(new Map(all.months).get(2026 * 100 + 2)).toBe(1);

  const filtered = queryAtlases(atlases, starts, {
    zone: "Africa/Johannesburg",
    period: 2026 * 100 + 3,
    query: "artist a",
    flag: 0,
    hours: true,
    group: "Tracks",
    offset: 0,
    rankOffset: 0,
  });
  expect(filtered.plays).toBe(1);
  expect(filtered.ms).toBe(120_000);
  expect(filtered.ranks[0]).toMatchObject({
    key: "Song One · Artist A",
    value: 120_000,
    target: "spotify:track:1",
  });
  expect(filtered.events).toHaveLength(1);
});
