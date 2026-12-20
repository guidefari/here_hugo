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

it("introduces the reader once and links each Effect solution from the recap", async () => {
  const { frames } = await compile("Day 4", day04Frames, day04HoverSymbols);
  expect(frames).toHaveLength(12);
  expect(frames[2]?.technology).toBe("typescript");
  expect(
    frames.slice(1, -1).map((frame) => frame.execution?.mode ?? frame.execution?.demo),
  ).toEqual([
    "framing",
    "success",
    "disconnect",
    "fallback",
    "reconnect",
    "batching",
    "search",
    "pagination",
    "export",
    "subscription",
  ]);
  const links = frames.at(-1)?.links?.map(({ href }) => href);
  for (const [index, frame] of frames.entries()) {
    if (frame.snapshot) {
      expect(frame.lines.length, frame.title).toBeLessThanOrEqual(24);
      expect(frame.references?.length, frame.title).toBeGreaterThan(0);
    }
    if (index >= 3 && index < frames.length - 1) {
      expect(frame.technology).toBe("effect");
      expect(links).toContain(`?step=${index + 1}`);
    }
    if (index >= 1 && index < frames.length - 1) {
      expect(
        frame.lines.some(({ id }) => id === frame.execution?.line),
        frame.title,
      ).toBe(true);
    }
  }
}, 30_000);
