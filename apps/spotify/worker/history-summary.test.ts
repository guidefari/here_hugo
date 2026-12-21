import { expect, it } from "vitest";
import { monthStarts, summarizeAtlas } from "./history-summary";

const track = (artist: string): [string, string, string, string] => [
  "spotify:track:x",
  "Title",
  artist,
  "Album",
];

it("starts months at local midnight in the requested zone", () => {
  const starts = monthStarts("Africa/Johannesburg", 2026, 2026);
  const march = starts.find((start) => start.key === 2026 * 100 + 3);
  expect(march?.at).toBe(Date.UTC(2026, 1, 28, 22));
});

it("counts plays and measured time per local month and per year", () => {
  const starts = monthStarts("Africa/Johannesburg", 2025, 2026);
  const summary = summarizeAtlas(
    [
      {
        tracks: [track("A"), track("B")],
        rows: [
          [Date.UTC(2026, 1, 28, 23), 0, 60_000, 0],
          [Date.UTC(2026, 1, 28, 21), 1, null, 1],
          [Date.UTC(2025, 5, 1, 12), 0, 30_000, 0],
        ],
      },
    ],
    starts,
  );
  const months = new Map(summary.months.map(([key, plays, ms]) => [key, [plays, ms]]));
  expect(months.get(2026 * 100 + 3)).toEqual([1, 60_000]);
  expect(months.get(2026 * 100 + 2)).toEqual([1, 0]);
  expect(months.get(2026)).toEqual([2, 60_000]);
  expect(months.get(2025)).toEqual([1, 30_000]);
  expect(summary).toMatchObject({ plays: 3, ms: 90_000, measured: 2, skips: 1, artists: 2 });
});
