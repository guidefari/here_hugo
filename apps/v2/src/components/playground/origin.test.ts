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

  it("returns to the Day 4 streaming HTTP review step", () => {
    expect(snapshotOrigin("day-04/06-progress", "12")).toEqual({
      href: "/effect-pilled-day-4-streaming-http/?step=12",
      label: "Day 4, step 12",
    });
  });

  it("returns to the start of Day 4 without a valid step", () => {
    for (const from of [null, "1", "0", "-2", "abc", "1000", "6&x=1"]) {
      expect(snapshotOrigin("day-04/01-typescript", from)).toEqual({
        href: "/effect-pilled-day-4-streaming-http/",
        label: "Day 4",
      });
    }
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
