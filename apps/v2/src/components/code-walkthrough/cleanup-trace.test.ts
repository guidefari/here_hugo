import { expect, it } from "vitest";
import { applyTraceEvent, idleTrace, traceSummary } from "./trace-state";
import type { TraceState } from "./trace-state";

const scenarios: ReadonlyArray<TraceState["scenario"]> = ["cleanup", "cleanup-typescript"];

it.each(scenarios)(
  "%s distinguishes stopped import work from a session still closing",
  (scenario) => {
    let state = idleTrace("cleanup", scenario);
    state = applyTraceEvent(state, { type: "started" });
    state = applyTraceEvent(state, { type: "left", at: 1200 });
    state = applyTraceEvent(state, {
      type: "begin",
      at: 1200,
      lane: "close session",
      kind: "work",
    });
    expect(traceSummary(state)).toBe("Import cancelled. Waiting for the session to close.");
    state = applyTraceEvent(state, {
      type: "end",
      at: 2200,
      lane: "close session",
      interrupted: false,
    });
    state = applyTraceEvent(state, { type: "settled", at: 2200, outcome: "cancelled" });
    expect(traceSummary(state)).toBe(
      "Import cancelled. The session closed before the import returned.",
    );
  },
);

it.each(scenarios)(
  "%s does not report successful cleanup when the cleanup run fails",
  (scenario) => {
    let state = idleTrace("cleanup", scenario);
    state = applyTraceEvent(state, { type: "started" });
    state = applyTraceEvent(state, { type: "left", at: 1200 });
    state = applyTraceEvent(state, { type: "settled", at: 1300, outcome: "failed" });
    expect(traceSummary(state)).toBe("Failed.");
  },
);
