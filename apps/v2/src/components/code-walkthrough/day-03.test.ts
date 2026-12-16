import { expect, it } from "vitest";
import { compile } from "./compile";
import { day03Frames, day03HoverSymbols, day03SharedFiles } from "./day-03";
import { stepSections } from "./navigation";
import { findSnapshot } from "./snapshots";

it("pairs TypeScript and Effect inside each scenario", () => {
  expect(stepSections(day03Frames)).toEqual([
    { label: "Three at a time", start: 0, end: 4 },
    { label: "User cancels", start: 4, end: 9 },
    { label: "Cleanup", start: 9, end: 11 },
    { label: "One product fails", start: 11, end: 14 },
    { label: "Beyond a worker pool", start: 14, end: 18 },
    { label: "What Effect buys us", start: 18, end: 19 },
  ]);
});

it("shows the real runnable file paths and imports for the Effect examples", () => {
  const examples = day03Frames.filter((frame) => frame.filename.startsWith("src/"));
  expect(examples).toHaveLength(9);
  for (const frame of examples) {
    const snapshot = findSnapshot(frame.snapshot ?? "");
    expect(frame.lines.map(({ text }) => text).join("\n")).toBe(
      snapshot?.files[frame.filename]?.trimEnd(),
    );
    expect(frame.lines.some(({ text }) => text.includes("../shared/"))).toBe(false);
  }
});

it("compiles the Day 3 experience with real source code and valid execution targets", async () => {
  const walkthrough = await compile("Day 3", day03Frames, day03HoverSymbols, day03SharedFiles);
  expect(walkthrough.frames[0]).toMatchObject({
    title: "How many imports should run at once?",
    links: [
      {
        text: "first wrote about it",
        href: "https://guidefari.com/bounded-concurrency-first/",
      },
      {
        text: "bounded concurrency from BK",
        href: "https://digitalgarden.bhekani.com/bounded-concurrency-first/",
      },
    ],
  });
  expect(walkthrough.frames.filter((frame) => frame.pool)).toHaveLength(8);
  expect(walkthrough.frames.some((frame) => frame.title === "Build a worker pool")).toBe(true);
  expect(walkthrough.frames.at(-1)?.docs).toContainEqual({
    label: "Run the Day 3 examples",
    href: "https://github.com/guidefari/effect-pilled/tree/main/packages/day-03-bounded-concurrency",
    icon: "/walkthrough/github.svg",
    description: "TypeScript worker pool, Effect, and a local HTTP demo",
  });
}, 30_000);

it("links every Day 3 code step to the snapshot that runs its concept", async () => {
  const walkthrough = await compile("Day 3", day03Frames, day03HoverSymbols, day03SharedFiles);
  expect(walkthrough.frames[12]?.variant?.snapshot).toBe("day-03/09-pool-failure");
  expect(walkthrough.frames[5]?.variant).toBeUndefined();
  expect(walkthrough.frames.map((frame) => frame.snapshot)).toEqual([
    undefined,
    undefined,
    "day-03/04-worker-pool",
    "day-03/10-effect-foreach",
    undefined,
    "day-03/07-pool-unwired",
    "day-03/15-effect-finish-current",
    "day-03/06-pool-cancel",
    "day-03/11-effect-cancel",
    "day-03/14-typescript-cleanup",
    "day-03/13-effect-cleanup",
    undefined,
    "day-03/08-pool-uncoordinated",
    "day-03/12-effect-failure",
    undefined,
    "day-03/20-stream-rows",
    "day-03/21-named-loads",
    "day-03/22-weighted-imports",
    undefined,
  ]);
});

it("gives each implementation the same concurrency, cancellation and failure conditions", () => {
  const pairs = [
    { plainIndex: 2, effectIndex: 3 },
    { plainIndex: 5, effectIndex: 6 },
    { plainIndex: 7, effectIndex: 8 },
    { plainIndex: 12, effectIndex: 13 },
  ];
  for (const { plainIndex, effectIndex } of pairs) {
    expect(day03Frames[plainIndex]?.technology).toBe("typescript");
    expect(day03Frames[effectIndex]?.technology).toBe("effect");
    const plain = day03Frames[plainIndex]?.pool;
    const effect = day03Frames[effectIndex]?.pool;
    expect(plain?.implementation).toBe(plainIndex === 12 ? "uncoordinated" : "typescript");
    expect(effect?.implementation).toBe("effect");
    expect(effect?.concurrency).toBe(plain?.concurrency);
    expect(effect?.cancelAt).toBe(plain?.cancelAt);
    expect(effect?.cancelPolicy).toBe(plain?.cancelPolicy);
    expect(effect?.fail).toEqual(plain?.fail);
  }
});

it("pairs each cancellation policy with its own runnable code", () => {
  const examples = day03Frames.filter((frame) => frame.pool?.cancelAt !== undefined);
  expect(examples.map((frame) => frame.pool?.cancelPolicy)).toEqual([
    "finish-current",
    "finish-current",
    "interrupt",
    "interrupt",
  ]);
  for (const frame of examples) {
    expect(frame.variant).toBeUndefined();
    expect(frame.snapshot).toBeDefined();
    const source = frame.lines.map((line) => line.text).join("\n");
    if (frame.technology === "effect") {
      expect(source.includes("Effect.uninterruptible(importProduct(id))")).toBe(
        frame.pool?.cancelPolicy === "finish-current",
      );
    } else {
      expect(source.includes("await importOne(next.value, { signal })")).toBe(
        frame.pool?.cancelPolicy === "interrupt",
      );
    }
  }
});

it("uses the same direct native Effect program for success, cancellation and failure", async () => {
  const walkthrough = await compile("Day 3", day03Frames, day03HoverSymbols, day03SharedFiles);
  const programs = walkthrough.frames.filter(
    (frame) =>
      frame.pool?.implementation === "effect" && frame.pool.cancelPolicy !== "finish-current",
  );
  expect(programs).toHaveLength(3);
  for (const frame of programs) {
    expect(frame.code).toBe(programs[0]?.code);
    expect(frame.code).toContain("Effect.forEach(productIds, importProduct, {");
    expect(frame.code).toContain("concurrency: 3,");
    expect(frame.code).not.toMatch(/options\.|Effect\.gen|Effect\.raceFirst|Number\.isInteger/);
  }
});
