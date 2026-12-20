import { Match, Schema } from "effect";

export const InlineExecution = Schema.Struct({
  demo: Schema.Literals([
    "framing",
    "reply",
    "typescript",
    "effect",
    "search",
    "batching",
    "pagination",
    "progress",
    "export",
    "polling",
    "subscription",
    "reconnect",
    "retry",
  ]),
  mode: Schema.optional(Schema.Literals(["success", "stop", "disconnect", "fallback"])),
  line: Schema.String,
});
export type InlineExecution = typeof InlineExecution.Type;

const FramingStep = Schema.Struct({
  label: Schema.String,
  previous: Schema.String,
  incoming: Schema.String,
  answer: Schema.String,
  status: Schema.String,
});
export type FramingStep = typeof FramingStep.Type;

export const ExecutionEvent = Schema.Union([
  Schema.Struct({ type: Schema.Literal("framing"), step: FramingStep }),
  Schema.Struct({ type: Schema.Literal("started") }),
  Schema.Struct({ type: Schema.Literal("line"), text: Schema.String }),
  Schema.Struct({
    type: Schema.Literal("settled"),
    outcome: Schema.Literals(["completed", "failed"]),
  }),
]);
export type ExecutionEvent = typeof ExecutionEvent.Type;

export const ExecutionState = Schema.Struct({
  key: Schema.String,
  started: Schema.Boolean,
  lines: Schema.Array(Schema.String),
  framing: Schema.optionalKey(FramingStep),
  outcome: Schema.NullOr(Schema.Literals(["completed", "failed"])),
});
export type ExecutionState = typeof ExecutionState.Type;

export const idleExecution = (key: string): ExecutionState => ({
  key,
  started: false,
  lines: [],
  outcome: null,
});

export function applyExecutionEvent(state: ExecutionState, event: ExecutionEvent): ExecutionState {
  if (state.outcome !== null) {
    return state;
  }
  return Match.value(event).pipe(
    Match.discriminatorsExhaustive("type")({
      framing: ({ step }) => ({ ...state, framing: step }),
      started: () => ({ ...state, started: true }),
      line: ({ text }) => ({ ...state, lines: [...state.lines, text].slice(-64) }),
      settled: ({ outcome }) => ({ ...state, outcome }),
    }),
  );
}
