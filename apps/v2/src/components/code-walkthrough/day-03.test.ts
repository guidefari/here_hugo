import { expect, it } from "vitest";
import { compile } from "./compile";
import { day03Frames, day03HoverSymbols, day03SharedFiles } from "./day-03";

it("compiles the Day 3 experience with real source code and valid execution targets", async () => {
  const walkthrough = await compile("Day 3", day03Frames, day03HoverSymbols, day03SharedFiles);
  expect(walkthrough.frames.filter((frame) => frame.pool)).toHaveLength(9);
  expect(walkthrough.frames.some((frame) => frame.title === "What is a worker pool?")).toBe(true);
}, 30_000);
