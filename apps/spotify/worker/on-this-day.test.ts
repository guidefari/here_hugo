import { expect, it } from "vitest";
import type { Atlas } from "../shared/atlas";
import { extractOnThisDayYear } from "./on-this-day";

it("picks plays matching the local calendar day and groups top albums", () => {
  const atlas: Atlas = {
    tracks: [
      ["spotify:track:1111111111111111111111", "Track 1", "Artist A", "Album One"],
      ["spotify:track:2222222222222222222222", "Track 2", "Artist A, Guest", "Album One"],
      ["spotify:track:3333333333333333333333", "Track 3", "Artist B", "Album Two"],
    ],
    rows: [
      [Date.UTC(2024, 11, 21, 22, 30), 0, 120_000, 0],
      [Date.UTC(2024, 11, 22, 10, 0), 1, 120_000, 0],
      [Date.UTC(2024, 11, 22, 11, 0), 2, 120_000, 0],
      [Date.UTC(2024, 11, 22, 12, 0), 2, 29_999, 1],
      [Date.UTC(2024, 11, 22, 22, 0), 2, 120_000, 0],
    ],
  };
  const result = extractOnThisDayYear(2024, "12-22", "Africa/Johannesburg", atlas, null);
  expect(result).toEqual({
    year: 2024,
    day: "2024-12-22",
    plays: 3,
    albums: [
      {
        title: "Album One",
        detail: "Artist A",
        sample: "spotify:track:1111111111111111111111",
        plays: 2,
      },
      {
        title: "Album Two",
        detail: "Artist B",
        sample: "spotify:track:3333333333333333333333",
        plays: 1,
      },
    ],
  });
});

it("skips non-leap years cleanly for February 29", () => {
  const atlas: Atlas = { tracks: [], rows: [] };
  expect(extractOnThisDayYear(2023, "02-29", "UTC", atlas, null)).toBeNull();
});
