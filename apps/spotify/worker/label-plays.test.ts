import { expect, it } from "vitest";
import { labelTotals, releaseKey, tally } from "./label-plays";
import type { Tally } from "./label-plays";

it("matches plays to a label's releases by lead artist and album, ignoring case", () => {
  expect(releaseKey("Skee Mask, Zenker Brothers", "Pool")).toBe(releaseKey("skee mask", "POOL"));
  const plays: Tally = new Map();
  tally(plays, "Skee Mask", "Pool", 10);
  tally(plays, "Skee Mask, Someone", "Pool", 30);
  tally(plays, "Other", "Elsewhere", 20);
  tally(plays, "Nobody", "", 40);
  const totals = labelTotals(
    [
      { label: "Ilian Tape", artist: "Skee Mask", album: "Pool" },
      { label: "Ilian Tape", artist: "Skee Mask", album: "Pool" },
      { label: "Warp", artist: "Nobody", album: "Unheard" },
    ],
    plays,
  );
  expect(totals["ilian tape"]).toEqual({ plays: 2, last: 30 });
  expect(totals.warp).toEqual({ plays: 0, last: null });
});
