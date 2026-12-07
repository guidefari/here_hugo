import { expect, it } from "vitest";
import { compile } from "./compile";
import { day03Frames, day03HoverSymbols, day03SharedFiles } from "./day-03";
import { stepSections } from "./navigation";

it("groups the Day 3 steps into the problem, both implementations and a wrap up", () => {
  expect(stepSections(day03Frames)).toEqual([
    { label: "The problem", start: 0, end: 3 },
    { label: "Plain TypeScript", start: 3, end: 8 },
    { label: "Effect", start: 8, end: 12 },
    { label: "Wrap up", start: 12, end: 13 },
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
    walkthrough.frames.some(
      (frame) => frame.title === "Build a pool from workers and a shared iterator",
    ),
  ).toBe(true);
  expect(walkthrough.frames.at(-1)?.docs).toContainEqual({
    label: "Run the Day 3 examples",
    href: "https://github.com/guidefari/effect-pilled/tree/main/packages/day-03-bounded-concurrency",
    icon: "/walkthrough/github.svg",
    description: "TypeScript worker pool, Effect, and a local HTTP demo",
  });
}, 30_000);
