import { Schema } from "effect";
import { expect, it } from "vitest";
import { Position, SampleSize, samplePositions } from "./evidence-sampling";

const position = Schema.decodeUnknownSync(Position);
const size = Schema.decodeUnknownSync(SampleSize);
it("samples across the full selection rather than its opening album block", () => {
  const positions = Array.from({ length: 120 }, (_, i) => position(i));
  const chosen = samplePositions(positions, "synthetic-snapshot-one", size(24));
  expect(chosen).toHaveLength(24);
  expect(chosen.every((p, i) => p >= i * 5 && p < (i + 1) * 5)).toBe(true);
  expect(new Set(chosen).size).toBe(24);
  expect(samplePositions(positions, "synthetic-snapshot-one", size(24))).toEqual(chosen);
  expect(positions).toEqual(Array.from({ length: 120 }, (_, i) => position(i)));
});
it("retains every position in small selections and missing-position gaps", () => {
  const positions = [position(0), position(3), position(9), position(30)];
  expect(samplePositions(positions, "synthetic", size(24))).toEqual(positions);
  expect(samplePositions([], "synthetic", size(24))).toEqual([]);
  expect(Schema.decodeUnknownOption(SampleSize)(0)).toMatchObject({ _tag: "None" });
  expect(Schema.decodeUnknownOption(SampleSize)(73)).toMatchObject({ _tag: "None" });
  expect(Schema.decodeUnknownOption(Position)(-1)).toMatchObject({ _tag: "None" });
});
