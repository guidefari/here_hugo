import { Schema } from "effect";
import type { ScenarioEvent } from "../cancellation-demo/scenario";

const at = Schema.Number;
const attempt = Schema.Int;

export const RunEvent = Schema.Union([
  Schema.Struct({ type: Schema.Literal("started") }),
  Schema.Struct({ type: Schema.Literal("tick"), at }),
  Schema.Struct({ type: Schema.Literal("request"), at, attempt }),
  Schema.Struct({ type: Schema.Literal("response"), at, attempt, status: Schema.Int }),
  Schema.Struct({ type: Schema.Literal("aborted"), at, attempt }),
  Schema.Struct({ type: Schema.Literal("left"), at }),
  Schema.Struct({
    type: Schema.Literal("settled"),
    at,
    outcome: Schema.Literals(["completed", "cancelled", "failed"]),
  }),
]);
export type RunEvent = typeof RunEvent.Type;

export const Segment = Schema.Struct({
  kind: Schema.Literals(["request", "wait"]),
  attempt,
  start: Schema.Number,
  end: Schema.NullOr(Schema.Number),
  status: Schema.NullOr(Schema.Int),
  aborted: Schema.Boolean,
});
export type Segment = typeof Segment.Type;

export const RunState = Schema.Struct({
  key: Schema.String,
  started: Schema.Boolean,
  now: Schema.Number,
  leftAt: Schema.NullOr(Schema.Number),
  settled: Schema.NullOr(
    Schema.Struct({
      at: Schema.Number,
      outcome: Schema.Literals(["completed", "cancelled", "failed"]),
    }),
  ),
  segments: Schema.Array(Segment),
});
export type RunState = typeof RunState.Type;

export const RunPhase = Schema.Literals(["request", "wait", "cancelled", "completed"]);
export type RunPhase = typeof RunPhase.Type;

export const RunTarget = Schema.Literals([
  "request",
  "response",
  "rejected",
  "failed",
  "wait",
  "cancelled",
  "completed",
]);
export type RunTarget = typeof RunTarget.Type;

export const RunExpectation = Schema.Struct({
  outcome: Schema.Literals(["completed", "cancelled"]),
  attempts: Schema.Int,
  stops: Schema.Literals(["at once", "after the wait", "never"]),
});
export type RunExpectation = typeof RunExpectation.Type;

export const toRunEvent = (event: ScenarioEvent): RunEvent => event;

export const idleRun = (key: string): RunState => ({
  key,
  started: false,
  now: 0,
  leftAt: null,
  settled: null,
  segments: [],
});

const close = (segments: ReadonlyArray<Segment>, end: number, patch: Partial<Segment> = {}) =>
  segments.map((segment) => (segment.end === null ? { ...segment, ...patch, end } : segment));

export function applyRunEvent(state: RunState, event: RunEvent): RunState {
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
    case "request":
      return {
        ...state,
        now,
        segments: [
          ...close(state.segments, event.at),
          {
            kind: "request",
            attempt: event.attempt,
            start: event.at,
            end: null,
            status: null,
            aborted: false,
          },
        ],
      };
    case "response":
      return {
        ...state,
        now,
        segments: [
          ...close(state.segments, event.at, { status: event.status }),
          ...(event.status >= 400
            ? [
                {
                  kind: "wait" as const,
                  attempt: event.attempt,
                  start: event.at,
                  end: null,
                  status: null,
                  aborted: false,
                },
              ]
            : []),
        ],
      };
    case "aborted":
      return { ...state, now, segments: close(state.segments, event.at, { aborted: true }) };
    case "left":
      return { ...state, now, leftAt: event.at };
    case "settled":
      return {
        ...state,
        now,
        settled: { at: event.at, outcome: event.outcome },
        segments: close(state.segments, event.at),
      };
  }
}

export function activePhase(state: RunState | null): RunPhase | null {
  if (state === null || !state.started) {
    return null;
  }
  if (state.settled) {
    return state.settled.outcome === "completed" ? "completed" : "cancelled";
  }
  const open = state.segments.find((segment) => segment.end === null);
  return open?.kind ?? null;
}

export function segmentTarget(segment: Segment): RunTarget {
  if (segment.kind === "wait") {
    return "wait";
  }
  if (segment.aborted) {
    return "failed";
  }
  if (segment.status === null) {
    return "request";
  }
  return segment.status >= 400 ? "rejected" : "response";
}

export function activeTarget(state: RunState | null): RunTarget | null {
  const phase = activePhase(state);
  if (phase === null || phase === "completed" || phase === "cancelled") {
    return phase;
  }
  const open = state?.segments.find((segment) => segment.end === null);
  return open ? segmentTarget(open) : phase;
}

export const requestCount = (state: RunState) =>
  state.segments.filter((segment) => segment.kind === "request").length;

export function formatDuration(ms: number) {
  return ms < 100 ? `${Math.max(0, Math.round(ms))}ms` : `${(ms / 1000).toFixed(1)}s`;
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

export function stopDelay(state: RunState) {
  return state.settled && state.leftAt !== null ? state.settled.at - state.leftAt : null;
}

export function runSummary(state: RunState | null) {
  if (state === null || !state.started) {
    return "Opening the product screen…";
  }
  const requests = requestCount(state);
  const left = state.leftAt === null ? "" : " The user has left.";
  if (state.settled) {
    const delay = stopDelay(state);
    const made = `${plural(requests, "request")} made.`;
    if (state.settled.outcome === "failed") {
      return `Failed without cancellation. ${made}`;
    }
    if (state.settled.outcome === "completed") {
      return delay === null
        ? `Finished. ${made}`
        : `Finished ${formatDuration(delay)} after the user left. ${made}`;
    }
    return delay === null
      ? `Cancelled. ${made}`
      : `Stopped ${formatDuration(delay)} after the user left. ${made}`;
  }
  const open = state.segments.find((segment) => segment.end === null);
  if (open?.kind === "request") {
    return `Request ${open.attempt} in flight.${left}`;
  }
  if (open?.kind === "wait") {
    return `Waiting before request ${open.attempt + 1}.${left}`;
  }
  return `Settling.${left}`;
}

const IMMEDIATE_MS = 250;

export function meetsExpectation(state: RunState | null, expected: RunExpectation) {
  const settled = state?.settled;
  if (!state || !settled || settled.outcome !== expected.outcome) {
    return false;
  }
  if (requestCount(state) !== expected.attempts) {
    return false;
  }
  const delay = stopDelay(state);
  if (delay === null) {
    return false;
  }
  if (expected.stops === "at once") {
    return delay <= IMMEDIATE_MS;
  }
  if (expected.stops === "after the wait") {
    return delay > IMMEDIATE_MS && settled.outcome === "cancelled";
  }
  return settled.outcome === "completed";
}
