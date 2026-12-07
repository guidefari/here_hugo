import { describe, expect, it } from "vitest";
import { allSnapshots, snapshotOrigin } from "./origin";

describe("snapshotOrigin", () => {
  it("returns to the post the snapshot came from", () => {
    expect(snapshotOrigin("day-02/04-signal-on-sleep", null)).toEqual({
      href: "/effect-pilled-day-2-cancellation/",
      label: "Day 2",
    });
  });

  it("returns to the step that linked here", () => {
    expect(snapshotOrigin("day-03/04-worker-pool", "6")).toEqual({
      href: "/effect-pilled-day-3-bounded-concurrency/?step=6",
      label: "Day 3, step 6",
    });
  });

  it("ignores a step that isn't a small positive integer", () => {
    for (const from of ["0", "-2", "abc", "1e3", "1000", "6&x=1"]) {
      expect(snapshotOrigin("day-01/01-bare-fetch", from).href).toBe(
        "/effect-pilled-day-1-typed-errors/",
      );
    }
  });

  it("falls back to the snapshot list for an unknown day", () => {
    expect(snapshotOrigin("day-09/01-later", "3")).toBe(allSnapshots);
  });
});
