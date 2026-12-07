import { describe, expect, it } from "vitest";
import { snapshots } from "./index";
import { listedSnapshots, seriesDays, snapshotDay } from "./listing";

describe("snapshot listing", () => {
  it("reads the day from a snapshot id", () => {
    expect(snapshotDay("day-03/04-worker-pool")).toBe(3);
    expect(snapshotDay("day-12/01-x")).toBe(12);
    expect(snapshotDay("nope")).toBeUndefined();
  });

  it("lists only snapshots whose day is published", () => {
    const days = new Set(
      listedSnapshots(snapshots, new Set([1, 2])).map(({ id }) =>
        id.slice(0, 6),
      ),
    );
    expect(days).toEqual(new Set(["day-01", "day-02"]));
  });

  it("collects the days of one series from entry frontmatter", () => {
    expect(
      seriesDays(
        [
          { data: { series: "effect-pilled", series_order: 1 } },
          { data: { series: "effect-pilled", series_order: 2 } },
          { data: { series: "other", series_order: 3 } },
          { data: { title: "no series" } },
          { data: null },
        ],
        "effect-pilled",
      ),
    ).toEqual(new Set([1, 2]));
  });
});
