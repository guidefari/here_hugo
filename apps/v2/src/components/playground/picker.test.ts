import { describe, expect, it } from "vitest";
import { groupByDay } from "./picker";

describe("groupByDay", () => {
  it("groups snapshots under their day in order", () => {
    expect(
      groupByDay([
        { id: "day-01/01-bare-fetch", title: "Day 1: a" },
        { id: "day-01/02-check-response", title: "Day 1: b" },
        { id: "day-03/04-worker-pool", title: "Day 3: c" },
      ]).map(({ day, snapshots }) => [day, snapshots.length]),
    ).toEqual([
      ["Day 1", 2],
      ["Day 3", 1],
    ]);
  });
});
