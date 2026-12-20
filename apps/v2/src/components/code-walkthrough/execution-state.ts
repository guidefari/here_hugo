import { Schema } from "effect";

export const InlineExecution = Schema.Struct({
  demo: Schema.Literals([
    "framing",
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

export const ExecutionEvent = Schema.Union([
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
  switch (event.type) {
    case "started":
      return { ...state, started: true };
    case "line":
      return { ...state, lines: [...state.lines, event.text].slice(-64) };
    case "settled":
      return { ...state, outcome: event.outcome };
  }
}
