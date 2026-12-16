import { expect, it } from "vitest";
import { compile } from "./compile";
import { day03Frames, day03HoverSymbols, day03SharedFiles } from "./day-03";
import { poolSource } from "./pool-source";
import { PoolRun } from "./pool-state";
import { Schema } from "effect";

it("keeps the visible and copied native concurrency option aligned with the selected limit", async () => {
  const source = day03Frames.find(({ snapshot }) => snapshot === "day-03/10-effect-foreach");
  if (!source) {
    throw new Error("Missing Effect frame");
  }
  const props = await compile("Effect", [source], day03HoverSymbols, day03SharedFiles);
  const original = props.frames[0];
  for (const limit of [1, 2, 3, 4]) {
    const frame = poolSource(original, limit);
    expect(frame.code).toContain(`concurrency: ${limit},`);
    expect(frame.code).toBe(
      frame.lines.map((line) => line.tokens.map((token) => token.text).join("")).join("\n"),
    );
    expect(frame.lines.map(({ id }) => id)).toEqual(original.lines.map(({ id }) => id));
    expect(frame.references).toEqual(original.references);
  }
  expect(original.code).toContain("concurrency: 3,");
});

it.each([0, -1, 1.5, Number.NaN])(
  "rejects invalid demo concurrency %s at the input boundary",
  (concurrency) => {
    expect(Schema.is(PoolRun)({ implementation: "effect", concurrency, focus: {} })).toBe(false);
  },
);
