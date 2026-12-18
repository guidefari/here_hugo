import { expect, it } from "vitest";
import { compile } from "./compile";
import { day04Frames, day04HoverSymbols } from "./day-04";
import { findSnapshot } from "./snapshots";

it("shows the same code the reader can run in each Day 4 workspace", () => {
  for (const frame of day04Frames) {
    if (frame.lines.length === 0) {
      continue;
    }
    const snapshot = findSnapshot(frame.snapshot ?? "");
    expect(frame.lines.map(({ text }) => text).join("\n"), frame.title).toBe(
      snapshot?.files[frame.filename]?.trimEnd(),
    );
  }
});

it("compiles the paired scenarios and links the recap to each Stream example", async () => {
  const { frames } = await compile("Day 4", day04Frames, day04HoverSymbols);
  expect(frames).toHaveLength(18);
  for (const index of [2, 4, 6, 8]) {
    expect(frames.slice(index, index + 2).map((frame) => frame.technology)).toEqual([
      "typescript",
      "effect",
    ]);
  }
  const links = frames.at(-1)?.links?.map(({ href }) => href);
  for (const [index, frame] of frames.entries()) {
    if (frame.snapshot) {
      expect(frame.references?.length, frame.title).toBeGreaterThan(0);
    }
    if (index >= 10 && index < 17) {
      expect(frame.technology).toBe("effect");
      expect(links).toContain(`?step=${index + 1}`);
    }
    if (index >= 2 && index < 17) {
      expect(
        frame.lines.some(({ id }) => id === frame.execution?.line),
        frame.title,
      ).toBe(true);
    }
  }
}, 30_000);
