import { expect, it } from "vitest";
import { compile } from "./compile";
import { day03Frames, day03HoverSymbols, day03SharedFiles } from "./day-03";
import { stepSections } from "./navigation";

it("groups the Day 3 steps into the problem, both implementations and a wrap up", () => {
  expect(stepSections(day03Frames)).toEqual([
    { label: "The problem", start: 0, end: 3 },
    { label: "Plain TypeScript", start: 3, end: 8 },
    { label: "Effect", start: 8, end: 12 },
    { label: "Other shapes", start: 12, end: 17 },
    { label: "Wrap up", start: 17, end: 18 },
  ]);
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
  expect(walkthrough.frames.filter((frame) => frame.pool)).toHaveLength(8);
  expect(
    walkthrough.frames.some((frame) => frame.title === "Process up to three products at a time"),
  ).toBe(true);
  expect(walkthrough.frames.at(-1)?.docs).toContainEqual({
    label: "Run the Day 3 examples",
    href: "https://github.com/guidefari/effect-pilled/tree/main/packages/day-03-bounded-concurrency",
    icon: "/walkthrough/github.svg",
    description: "TypeScript worker pool, Effect, and a local HTTP demo",
  });
}, 30_000);

it("links every Day 3 code step to the snapshot that runs its concept", async () => {
  const walkthrough = await compile("Day 3", day03Frames, day03HoverSymbols, day03SharedFiles);
  expect(walkthrough.frames.map((frame) => frame.snapshot)).toEqual([
    undefined,
    "day-03/02-one-at-a-time",
    "day-03/03-promise-all",
    "day-03/04-worker-pool",
    "day-03/04-worker-pool",
    "day-03/07-pool-cancel",
    "day-03/07-pool-cancel",
    "day-03/08-pool-failure",
    undefined,
    "day-03/10-effect-foreach",
    "day-03/11-effect-cancel",
    "day-03/12-effect-failure",
    undefined,
    "day-03/20-stream-rows",
    "day-03/21-named-loads",
    "day-03/21-named-loads",
    "day-03/22-weighted-imports",
    undefined,
  ]);
});
