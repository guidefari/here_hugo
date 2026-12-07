import { afterEach, expect, it, vi } from "vitest";
import { format } from "oxfmt";
import effectSource from "../cancellation-demo/effect.ts?raw";
import fetchOnlySource from "../cancellation-demo/fetch-only.ts?raw";
import networkSource from "../cancellation-demo/network.ts?raw";
import originalSource from "../cancellation-demo/original.ts?raw";
import typescriptSource from "../cancellation-demo/typescript.ts?raw";
import { runScenario } from "../cancellation-demo/scenario";
import { compile } from "./compile";
import { day02Frames, day02HoverSymbols, day02SharedFiles, SLEEP_SOURCE } from "./day-02";
import { applyRunEvent, idleRun, meetsExpectation, runSummary } from "./run-state";
import type { RunState } from "./run-state";

afterEach(() => vi.useRealTimers());

const executed = {
  original: originalSource,
  "fetch-only": fetchOnlySource,
  typescript: typescriptSource,
  effect: effectSource,
};

async function normalize(source: string) {
  const result = await format("snippet.ts", source, { printWidth: 320, objectWrap: "collapse" });
  expect(result.errors).toEqual([]);
  return result.code
    .split("\n")
    .map((text) => text.trim().replace(/[;,]$/u, ""))
    .filter((text) => text.length > 0 && !text.startsWith("import "));
}

function containsInOrder(haystack: ReadonlyArray<string>, needle: ReadonlyArray<string>) {
  for (let start = 0; start + needle.length <= haystack.length; start++) {
    if (needle.every((text, offset) => haystack[start + offset] === text)) {
      return true;
    }
  }
  return false;
}

it("every live step displays exactly the code it executes", async () => {
  const runs = day02Frames.filter((frame) => frame.run !== undefined);
  expect(runs).toHaveLength(6);
  for (const frame of runs) {
    const example = frame.run?.example;
    if (!example) {
      throw new Error(`Missing example for ${frame.title}`);
    }
    const shown = await normalize(frame.lines.map(({ text }) => text).join("\n"));
    expect(containsInOrder(await normalize(executed[example]), shown), frame.title).toBe(true);
  }
});

it("the sleep on screen is the sleep the simulated network uses", async () => {
  expect(containsInOrder(await normalize(networkSource), await normalize(SLEEP_SOURCE))).toBe(true);
});

it("compiles Day 2 with compiler hovers and validated run blocks", async () => {
  const walkthrough = await compile("Day 2", day02Frames, day02HoverSymbols, day02SharedFiles);
  const live = walkthrough.frames.filter((frame) => frame.run !== undefined);
  expect(live.map((frame) => frame.run?.example)).toEqual([
    "original",
    "fetch-only",
    "fetch-only",
    "typescript",
    "effect",
    "effect",
  ]);
  const sleepLine = walkthrough.frames
    .find((frame) => frame.title === "Pass the signal to sleep too")
    ?.lines.find(({ id }) => id === "signal-sleep");
  expect(sleepLine?.tokens.some((token) => token.text === "sleep" && token.hover)).toBe(true);
});

it("rejects a run block that names a line the step doesn't show", async () => {
  const [first] = day02Frames.filter((frame) => frame.run !== undefined);
  if (!first?.run) {
    throw new Error("Missing live step");
  }
  await expect(
    compile("Broken", [
      { ...first, run: { ...first.run, blocks: { ...first.run.blocks, wait: ["missing"] } } },
    ]),
  ).rejects.toThrow("Run block wait");
});

it("binds AbortSignal in prose to its compiler hover and MDN documentation", async () => {
  const walkthrough = await compile("Day 2", day02Frames, day02HoverSymbols, day02SharedFiles);
  const frame = walkthrough.frames.find((entry) => entry.title === "Pass a signal to fetch");
  expect(frame?.references?.some((reference) => reference.text === "AbortSignal")).toBe(true);
  const signalType = frame?.lines
    .find((line) => line.id === "signal-start")
    ?.tokens.find((token) => token.text === "AbortSignal");
  expect(signalType?.hover).toContain("MDN Reference");
  expect(
    frame?.docs.some(
      (doc) =>
        doc.href === "https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal" &&
        doc.icon === "/walkthrough/mdn.png",
    ),
  ).toBe(true);
});

it.each(
  day02Frames.filter((frame) => frame.run !== undefined).map((frame) => [frame.title, frame]),
)("the conclusion of '%s' is revealed by its real run", async (_title, frame) => {
  const run = frame.run;
  if (!run) {
    throw new Error("Missing run");
  }
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance"],
  });
  let state: RunState = idleRun("test");
  const done = runScenario(
    run,
    (event) => {
      state = applyRunEvent(state, event);
    },
    new AbortController().signal,
  );
  await vi.runAllTimersAsync();
  await done;
  expect(meetsExpectation(state, run.expect), runSummary(state)).toBe(true);
});

it("links every Day 2 code step to the snapshot that runs its concept", async () => {
  const walkthrough = await compile("Day 2", day02Frames, day02HoverSymbols, day02SharedFiles);
  expect(walkthrough.frames.map((frame) => frame.snapshot)).toEqual([
    undefined,
    "day-02/01-jittered-retry",
    "day-02/02-ignores-abort",
    "day-02/02-ignores-abort",
    "day-02/03-signal-on-fetch",
    "day-02/03-signal-on-fetch",
    "day-02/03-signal-on-fetch",
    "day-02/03-signal-on-fetch",
    "day-02/04-signal-on-sleep",
    "day-02/04-signal-on-sleep",
    "day-02/04-signal-on-sleep",
    "day-02/04-signal-on-sleep",
    undefined,
    "day-02/05-effect-interruption",
    "day-02/05-effect-interruption",
    "day-02/05-effect-interruption",
    "day-02/05-effect-interruption",
    undefined,
    "day-02/06-cancel-import",
    "day-02/07-cancel-batch",
    "day-02/08-cancel-refresh",
    undefined,
  ]);
}, 30_000);
