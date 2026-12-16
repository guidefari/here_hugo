import { expect, it } from "vitest";
import { applyTraceEvent, idleTrace, traceSummary } from "./trace-state";

it("distinguishes stopped import work from a session still closing", () => {
  let state = idleTrace("cleanup", "cleanup");
  state = applyTraceEvent(state, { type: "started" });
  state = applyTraceEvent(state, { type: "left", at: 1200 });
  state = applyTraceEvent(state, { type: "begin", at: 1200, lane: "close session", kind: "work" });
  expect(traceSummary(state)).toBe("Import cancelled. Waiting for the session to close.");
  state = applyTraceEvent(state, {
    type: "end",
    at: 2200,
    lane: "close session",
    interrupted: false,
  });
  state = applyTraceEvent(state, { type: "settled", at: 2200, outcome: "cancelled" });
  expect(traceSummary(state)).toBe("Import cancelled. Session closed before returning.");
});

it("does not report successful cleanup when the cleanup run fails", () => {
  let state = idleTrace("cleanup", "cleanup");
  state = applyTraceEvent(state, { type: "started" });
  state = applyTraceEvent(state, { type: "left", at: 1200 });
  state = applyTraceEvent(state, { type: "settled", at: 1300, outcome: "failed" });
  expect(traceSummary(state)).toBe("Failed.");
});
