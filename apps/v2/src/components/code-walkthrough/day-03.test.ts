import { expect, it } from "vitest";
import { compile } from "./compile";
import { day03Frames, day03HoverSymbols, day03SharedFiles } from "./day-03";
import { stepSections } from "./navigation";
import { findSnapshot } from "./snapshots";

it("pairs TypeScript and Effect inside each scenario", () => {
  expect(stepSections(day03Frames)).toEqual([
    { label: "Three at a time", start: 0, end: 4 },
    { label: "User cancels", start: 4, end: 8 },
    { label: "Cleanup", start: 8, end: 10 },
    { label: "One product fails", start: 10, end: 13 },
    { label: "Beyond a worker pool", start: 13, end: 17 },
    { label: "What Effect buys us", start: 17, end: 18 },
  ]);
});

it("shows the real runnable file paths and imports for the Effect examples", () => {
  const examples = day03Frames.filter((frame) => frame.filename.startsWith("src/"));
  expect(examples).toHaveLength(8);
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
    title: "Today's subject: bounded concurrency",
    explanation: "Taking it full circle to a concept I learnt from BK.",
    links: [
      {
        text: "Taking it full circle",
        href: "https://guidefari.com/bounded-concurrency-first/",
      },
      {
        text: "a concept I learnt from BK",
        href: "https://digitalgarden.bhekani.com/bounded-concurrency-first/",
      },
    ],
  });
  expect(walkthrough.frames.filter((frame) => frame.pool)).toHaveLength(7);
  expect(walkthrough.frames.some((frame) => frame.title === "Write the worker pool")).toBe(true);
  expect(walkthrough.frames.at(-1)?.docs).toContainEqual({
    label: "Run the Day 3 examples",
    href: "https://github.com/guidefari/effect-pilled/tree/main/packages/day-03-bounded-concurrency",
    icon: "/walkthrough/github.svg",
    description: "TypeScript worker pool, Effect, and a local HTTP demo",
  });
}, 30_000);

it("links every Day 3 code step to the snapshot that runs its concept", async () => {
  const walkthrough = await compile("Day 3", day03Frames, day03HoverSymbols, day03SharedFiles);
  expect(walkthrough.frames[11]?.variant?.snapshot).toBe("day-03/09-pool-failure");
  expect(walkthrough.frames[5]?.variant).toBeUndefined();
  expect(walkthrough.frames[6]?.snapshot).toBe("day-03/06-pool-cancel");
  expect(walkthrough.frames.map((frame) => frame.snapshot)).toEqual([
    undefined,
    undefined,
    "day-03/04-worker-pool",
    "day-03/10-effect-foreach",
    undefined,
    "day-03/07-pool-unwired",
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
    { plainIndex: 5, effectIndex: 7 },
    { plainIndex: 6, effectIndex: 7 },
    { plainIndex: 11, effectIndex: 12 },
  ];
  for (const { plainIndex, effectIndex } of pairs) {
    expect(day03Frames[plainIndex]?.technology).toBe("typescript");
    expect(day03Frames[effectIndex]?.technology).toBe("effect");
    const plain = day03Frames[plainIndex]?.pool;
    const effect = day03Frames[effectIndex]?.pool;
    expect(plain?.implementation).toBe(
      { 2: "typescript", 5: "unwired", 6: "typescript", 11: "uncoordinated" }[plainIndex],
    );
    expect(effect?.implementation).toBe("effect");
    expect(effect?.concurrency).toBe(plain?.concurrency);
    expect(effect?.cancelAt).toBe(plain?.cancelAt);
    expect(effect?.fail).toEqual(plain?.fail);
  }
});

it("explains how cancellation reaches requests already running", () => {
  const plain = day03Frames.find(({ title }) => title === "Cancellation only stops new imports");
  const corrected = day03Frames.find(({ title }) => title === "Cancel running imports");
  const effect = day03Frames.find(
    ({ title, technology }) => title === "Cancel running imports" && technology === "effect",
  );
  expect(plain?.explanation).toContain(
    "haven’t passed the cancellation signal into the work itself",
  );
  expect(plain?.variant).toBeUndefined();
  expect(corrected?.snapshot).toBe("day-03/06-pool-cancel");
  expect(`${corrected?.explanation} ${corrected?.implication}`).toContain(
    "can stop the running imports",
  );
  expect(effect?.implication).toContain("Nothing saves after cancellation");
  for (const frame of [plain, effect]) {
    expect(
      frame?.links?.some((link) => "href" in link && link.href.startsWith("/play/?snapshot=")),
    ).toBe(true);
  }
});

it("uses the same direct native Effect program for success, cancellation and failure", async () => {
  const walkthrough = await compile("Day 3", day03Frames, day03HoverSymbols, day03SharedFiles);
  const programs = walkthrough.frames.filter((frame) => frame.pool?.implementation === "effect");
  expect(programs).toHaveLength(3);
  for (const frame of programs) {
    expect(frame.code).toBe(programs[0]?.code);
    expect(frame.code).toContain("Effect.forEach(productIds, importProduct, {");
    expect(frame.code).toContain("concurrency: 3,");
    expect(frame.code).not.toMatch(/options\.|Effect\.gen|Effect\.raceFirst|Number\.isInteger/);
  }
});
