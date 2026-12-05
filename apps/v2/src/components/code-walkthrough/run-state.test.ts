import { expect, it } from "vitest";
import {
  activePhase,
  activeTarget,
  applyRunEvent,
  idleRun,
  meetsExpectation,
  runSummary,
  segmentTarget,
} from "./run-state";
import type { RunEvent, RunState } from "./run-state";

const play = (events: ReadonlyArray<RunEvent>) =>
  events.reduce<RunState>(applyRunEvent, idleRun("run"));

const leftDuringWait: ReadonlyArray<RunEvent> = [
  { type: "started" },
  { type: "request", at: 0, attempt: 1 },
  { type: "response", at: 1800, attempt: 1, status: 503 },
  { type: "left", at: 3000 },
];

it("builds request and wait segments from real events", () => {
  const state = play(leftDuringWait);
  expect(state.segments.map(({ kind, start, end }) => [kind, start, end])).toEqual([
    ["request", 0, 1800],
    ["wait", 1800, null],
  ]);
  expect(activePhase(state)).toBe("wait");
  expect(runSummary(state)).toBe("Waiting before request 2. The user has left.");
});

it("measures how long work continued after the caller left", () => {
  const state = play([...leftDuringWait, { type: "settled", at: 4800, outcome: "cancelled" }]);
  expect(state.segments.at(-1)?.end).toBe(4800);
  expect(runSummary(state)).toBe("Stopped 1.8s after the user left. 1 request made.");
  expect(
    meetsExpectation(state, { outcome: "cancelled", attempts: 1, stops: "after the wait" }),
  ).toBe(true);
  expect(meetsExpectation(state, { outcome: "cancelled", attempts: 1, stops: "at once" })).toBe(
    false,
  );
});

it("marks an aborted request and ignores anything after settling", () => {
  const state = play([
    { type: "started" },
    { type: "request", at: 0, attempt: 1 },
    { type: "left", at: 1200 },
    { type: "aborted", at: 1201, attempt: 1 },
    { type: "settled", at: 1202, outcome: "cancelled" },
    { type: "request", at: 4000, attempt: 2 },
  ]);
  expect(state.segments).toHaveLength(1);
  expect(state.segments[0]?.aborted).toBe(true);
  expect(activePhase(state)).toBe("cancelled");
  expect(meetsExpectation(state, { outcome: "cancelled", attempts: 1, stops: "at once" })).toBe(
    true,
  );
});

it("never confirms a conclusion before the run has settled", () => {
  expect(
    meetsExpectation(play(leftDuringWait), { outcome: "completed", attempts: 2, stops: "never" }),
  ).toBe(false);
  expect(activePhase(idleRun("idle"))).toBeNull();
  expect(runSummary(null)).toBe("Opening the product screen…");
});

it("maps each timeline segment to the code path it actually took", () => {
  const state = play(leftDuringWait);
  const [request] = state.segments;
  if (!request) {
    throw new Error("Missing request segment");
  }
  expect(state.segments.map(segmentTarget)).toEqual(["rejected", "wait"]);
  expect(activeTarget(state)).toBe("wait");
  expect(segmentTarget({ ...request, status: 200 })).toBe("response");
  expect(segmentTarget({ ...request, status: null })).toBe("request");
  expect(segmentTarget({ ...request, status: null, aborted: true })).toBe("failed");
});
