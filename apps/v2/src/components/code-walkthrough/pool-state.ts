import { Schema } from "effect";

export const PoolImplementation = Schema.Literals(["unbounded", "typescript", "effect"]);
export const PoolStage = Schema.Literals(["fetch", "save"]);
export const PoolRun = Schema.Struct({
  implementation: PoolImplementation,
  concurrency: Schema.Literals([1, 2, 3, 4, 8]),
  cancelAt: Schema.optional(Schema.Number),
  cancelPolicy: Schema.optional(Schema.Literals(["finish-current", "interrupt"])),
  fail: Schema.optional(
    Schema.Struct({
      id: Schema.Int,
      afterMs: Schema.Number,
      policy: Schema.Literals(["continue", "stop"]),
    }),
  ),
  limits: Schema.optional(Schema.Boolean),
  focus: Schema.Record(Schema.String, Schema.Array(Schema.String)),
});
export type PoolRun = typeof PoolRun.Type;

export const PoolEvent = Schema.Union([
  Schema.Struct({ type: Schema.Literal("started") }),
  Schema.Struct({ type: Schema.Literal("tick"), at: Schema.Number }),
  Schema.Struct({
    type: Schema.Literal("begin"),
    at: Schema.Number,
    id: Schema.Int,
    stage: PoolStage,
  }),
  Schema.Struct({
    type: Schema.Literal("end"),
    at: Schema.Number,
    id: Schema.Int,
    outcome: Schema.Literals(["done", "interrupted", "failed"]),
  }),
  Schema.Struct({ type: Schema.Literal("cancel"), at: Schema.Number }),
  Schema.Struct({ type: Schema.Literal("stopping"), at: Schema.Number, id: Schema.Int }),
  Schema.Struct({ type: Schema.Literal("pause"), paused: Schema.Boolean }),
  Schema.Struct({
    type: Schema.Literal("settled"),
    at: Schema.Number,
    outcome: Schema.Literals(["completed", "cancelled", "failed"]),
  }),
]);
export type PoolEvent = typeof PoolEvent.Type;

const Product = Schema.Struct({
  id: Schema.Int,
  slot: Schema.Int,
  phase: Schema.Literals([
    "waiting",
    "fetch",
    "save",
    "stopping",
    "saved",
    "interrupted",
    "failed",
  ]),
});
const Segment = Schema.Struct({
  id: Schema.Int,
  stage: PoolStage,
  start: Schema.Number,
  end: Schema.NullOr(Schema.Number),
  stopping: Schema.NullOr(Schema.Number),
  outcome: Schema.Literals(["running", "done", "interrupted", "failed"]),
});
export const PoolState = Schema.Struct({
  key: Schema.String,
  concurrency: Schema.Literals([1, 2, 3, 4, 8]),
  started: Schema.Boolean,
  paused: Schema.Boolean,
  now: Schema.Number,
  cancelledAt: Schema.NullOr(Schema.Number),
  settledAt: Schema.NullOr(Schema.Number),
  outcome: Schema.NullOr(Schema.Literals(["completed", "cancelled", "failed"])),
  products: Schema.Array(Product),
  segments: Schema.Array(Segment),
});
export type PoolState = typeof PoolState.Type;
export const productIds = Array.from({ length: 8 }, (_, index) => index + 1);
export const idlePool = (key: string, concurrency: PoolState["concurrency"]): PoolState => ({
  key,
  concurrency,
  started: false,
  paused: false,
  now: 0,
  cancelledAt: null,
  settledAt: null,
  outcome: null,
  products: productIds.map((id) => ({ id, slot: 0, phase: "waiting" })),
  segments: [],
});

export function poolResult(state: PoolState) {
  if (state.outcome !== "failed" && state.outcome !== "cancelled") {
    return null;
  }
  return {
    saved: state.products.filter((product) => product.phase === "saved").map(({ id }) => id),
    failed: state.products.filter((product) => product.phase === "failed").map(({ id }) => id),
    remaining: state.products
      .filter((product) => product.phase !== "saved" && product.phase !== "failed")
      .map(({ id }) => id),
  };
}

export function applyPoolEvent(state: PoolState, event: PoolEvent): PoolState {
  if (state.outcome !== null && !["tick", "stopping", "end"].includes(event.type)) {
    return state;
  }
  if (event.type === "started") {
    return { ...state, started: true };
  }
  if (event.type === "pause") {
    return { ...state, paused: event.paused };
  }
  const now = Math.max(state.now, event.at);
  switch (event.type) {
    case "tick":
      return { ...state, now };
    case "cancel":
      return { ...state, now, cancelledAt: event.at };
    case "settled":
      return { ...state, now, paused: false, settledAt: event.at, outcome: event.outcome };
    case "stopping":
      return {
        ...state,
        now,
        products: state.products.map((product) =>
          product.id === event.id ? { ...product, phase: "stopping" } : product,
        ),
        segments: state.segments.map((segment) =>
          segment.id === event.id && segment.end === null
            ? { ...segment, stopping: event.at }
            : segment,
        ),
      };
    case "begin": {
      const active = state.products.filter(
        (product) =>
          product.id !== event.id &&
          (product.phase === "fetch" || product.phase === "save" || product.phase === "stopping"),
      );
      const slot =
        Array.from({ length: state.concurrency }, (_, index) => index).find(
          (index) => !active.some((product) => product.slot === index),
        ) ?? 0;
      return {
        ...state,
        now,
        products: state.products.map((product) =>
          product.id === event.id ? { ...product, slot, phase: event.stage } : product,
        ),
        segments: [
          ...state.segments,
          {
            id: event.id,
            stage: event.stage,
            start: event.at,
            end: null,
            stopping: null,
            outcome: "running",
          },
        ],
      };
    }
    case "end": {
      const current = state.products.find((product) => product.id === event.id);
      let phase = current?.phase ?? "waiting";
      if (event.outcome === "interrupted") {
        phase = "interrupted";
      }
      if (event.outcome === "failed") {
        phase = "failed";
      }
      if (event.outcome === "done" && current?.phase === "save") {
        phase = "saved";
      }
      return {
        ...state,
        now,
        products: state.products.map((product) =>
          product.id === event.id ? { ...product, phase } : product,
        ),
        segments: state.segments.map((segment) =>
          segment.id === event.id && segment.end === null
            ? { ...segment, end: event.at, outcome: event.outcome }
            : segment,
        ),
      };
    }
  }
}

export function poolFocus(state: PoolState, pointed: string | null): ReadonlyArray<string> {
  if (pointed !== null) {
    return [pointed];
  }
  if (state.outcome !== null) {
    return [state.outcome];
  }
  return [
    ...new Set(
      state.products
        .filter((product) => product.phase === "fetch" || product.phase === "save")
        .map((product) => product.phase),
    ),
  ];
}
