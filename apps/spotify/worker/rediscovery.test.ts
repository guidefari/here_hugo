import { expect, it } from "vitest";
import type { Atlas } from "../shared/atlas";
import { buildRediscovery } from "./rediscovery";

it("finds forgotten tracks, biggest single-day repeat streaks and yearly eras", () => {
  const now = Date.UTC(2026, 11, 22);
  const oldDay = Date.UTC(2024, 3, 10, 12);
  const recentDay = Date.UTC(2026, 10, 10, 12);
  const oldUri = "spotify:track:1111111111111111111111";
  const recentUri = "spotify:track:2222222222222222222222";

  const rows2024: Array<Atlas["rows"][number]> = [];
  for (let i = 0; i < 16; i++) {
    rows2024.push([oldDay + i * 60_000, 0, 180_000, 0]);
  }
  const rows2026: Array<Atlas["rows"][number]> = [];
  for (let i = 0; i < 16; i++) {
    rows2026.push([recentDay + i * 60_000, 0, 180_000, 0]);
  }

  const page = buildRediscovery(
    [
      {
        year: 2024,
        atlas: {
          tracks: [[oldUri, "Old Favorite", "Artist A", "Album A"]],
          rows: rows2024,
        },
      },
      {
        year: 2026,
        atlas: {
          tracks: [[recentUri, "Still Spinning", "Artist B", "Album B"]],
          rows: rows2026,
        },
      },
    ],
    now,
    null,
  );

  expect(page.tracks).toHaveLength(1);
  expect(page.tracks[0]).toMatchObject({ uri: oldUri, title: "Old Favorite", plays: 16 });
  expect(page.streaks.map((s) => [s.title, s.plays, s.day])).toEqual([
    ["Still Spinning", 16, "2026-11-10"],
    ["Old Favorite", 16, "2024-04-10"],
  ]);
  expect(page.eras.map((e) => [e.year, e.topArtist, e.topAlbum, e.plays])).toEqual([
    [2026, "Artist B", "Album B", 16],
    [2024, "Artist A", "Album A", 16],
  ]);
});
