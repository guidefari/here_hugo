import { Schema } from "effect";
import { traceScenarios } from "../cancellation-demo/composition";
import type { TraceScenarioId } from "../cancellation-demo/composition";
import { formatDuration } from "./run-state";

const at = Schema.Number;
const kind = Schema.Literals(["work", "wait"]);
const outcome = Schema.Literals(["completed", "cancelled", "failed"]);

export const TraceScenario = Schema.Literals([
  "page-success",
  "page-failure",
  "imports-local",
  "imports-shared",
  "import",
  "batch",
  "refresh",
  "cleanup",
  "cleanup-typescript",
]);

export const TraceEvent = Schema.Union([
  Schema.Struct({ type: Schema.Literal("started") }),
  Schema.Struct({ type: Schema.Literal("tick"), at }),
  Schema.Struct({ type: Schema.Literal("failed"), at, lane: Schema.String }),
  Schema.Struct({ type: Schema.Literal("begin"), at, lane: Schema.String, kind }),
  Schema.Struct({
    type: Schema.Literal("end"),
    at,
    lane: Schema.String,
    interrupted: Schema.Boolean,
  }),
  Schema.Struct({ type: Schema.Literal("left"), at }),
  Schema.Struct({ type: Schema.Literal("settled"), at, outcome }),
]);
export type TraceEvent = typeof TraceEvent.Type;

export const TraceSegment = Schema.Struct({
  failed: Schema.optional(Schema.Boolean),
  lane: Schema.String,
  kind,
  start: Schema.Number,
  end: Schema.NullOr(Schema.Number),
  interrupted: Schema.Boolean,
});
export type TraceSegment = typeof TraceSegment.Type;

export const TraceState = Schema.Struct({
  key: Schema.String,
  scenario: TraceScenario,
  lanes: Schema.Array(Schema.String),
  started: Schema.Boolean,
  now: Schema.Number,
  leftAt: Schema.NullOr(Schema.Number),
  settled: Schema.NullOr(Schema.Struct({ at: Schema.Number, outcome })),
  segments: Schema.Array(TraceSegment),
});
export type TraceState = typeof TraceState.Type;

export const idleTrace = (key: string, scenario: TraceScenarioId): TraceState => ({
  key,
  scenario,
  lanes: traceScenarios[scenario].lanes,
  started: false,
  now: 0,
  leftAt: null,
  settled: null,
  segments: [],
});

const close = (
  segments: ReadonlyArray<TraceSegment>,
  end: number,
  interrupted: boolean,
  lane?: string,
) =>
  segments.map((segment) =>
    segment.end === null && (lane === undefined || segment.lane === lane)
      ? { ...segment, end, interrupted }
      : segment,
  );

export function applyTraceEvent(state: TraceState, event: TraceEvent): TraceState {
  if (state.settled !== null) {
    return state;
  }
  if (event.type === "started") {
    return { ...state, started: true };
  }
  const now = Math.max(state.now, event.at);
  switch (event.type) {
    case "tick":
      return { ...state, now };
    case "begin":
      return {
        ...state,
        now,
        segments: [
          ...close(state.segments, event.at, false, event.lane),
          { lane: event.lane, kind: event.kind, start: event.at, end: null, interrupted: false },
        ],
      };
    case "failed":
      return {
        ...state,
        now,
        segments: state.segments.map((segment) =>
          segment.lane === event.lane && segment.end === null
            ? { ...segment, end: event.at, failed: true }
            : segment,
        ),
      };
    case "end":
      return {
        ...state,
        now,
        segments: close(state.segments, event.at, event.interrupted, event.lane),
      };
    case "left":
      return { ...state, now, leftAt: event.at };
    case "settled":
      return {
        ...state,
        now,
        settled: { at: event.at, outcome: event.outcome },
        segments: close(state.segments, event.at, event.outcome !== "completed"),
      };
  }
}

export const openSegments = (state: TraceState | null) =>
  state?.started && state.settled === null
    ? state.segments.filter((segment) => segment.end === null)
    : [];

export const focusKey = (segment: TraceSegment) =>
  segment.kind === "wait" ? `${segment.lane}:wait` : segment.lane;

export function traceSummary(state: TraceState) {
  if (!state.started) {
    return "Starting the program…";
  }
  if (state.scenario.startsWith("cleanup") && state.leftAt !== null) {
    if (state.settled?.outcome === "cancelled") {
      return "Import cancelled. The session closed before the import returned.";
    }
    if (state.settled === null) {
      return "Import cancelled. Waiting for the session to close.";
    }
  }
  if (state.settled) {
    if (state.settled.outcome === "completed") {
      return "Finished.";
    }
    if (state.settled.outcome === "failed") {
      return "Failed.";
    }
    const delay = state.leftAt === null ? null : state.settled.at - state.leftAt;
    return delay === null
      ? "Interrupted."
      : `Interrupted ${formatDuration(delay)} after the user left.`;
  }
  const open = openSegments(state);
  const left = state.leftAt === null ? "" : " The user has left.";
  if (open.some((segment) => segment.kind === "wait")) {
    return `Waiting for the next run.${left}`;
  }
  return open.length === 0
    ? `Settling.${left}`
    : `Running ${open.map((segment) => segment.lane).join(" and ")}.${left}`;
}
