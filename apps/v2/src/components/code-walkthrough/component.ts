import { Effect, Predicate, Schema, Stream } from "effect";
import { Command, Component, Subscription, UiSchema } from "effect/ui";
import { Html, HtmlSubscription } from "effect/ui/html";
import { hoverText, TOOLTIP_ID } from "./code-view";
import { codePaneView, demoViews, paneMessages } from "./code-pane-view";
import type { PaneState } from "./code-pane-view";
import { controlsView } from "./controls-view";
import type { Transport } from "./controls-view";
import { lessonMapView } from "./lesson-map-view";
import { SeriesNav } from "./series-nav";
import { notesView } from "./notes-view";
import {
  activeTarget,
  applyRunEvent,
  idleRun,
  meetsExpectation,
  RunEvent,
  RunState,
} from "./run-state";
import { liveRun, liveTrace } from "./run-stream";
import { Walkthrough } from "./schema";
import { applyTraceEvent, idleTrace, TraceEvent, TraceState } from "./trace-state";
import type { Frame } from "./schema";
import { TYPE_DISMISS_EVENT } from "./type-dismissal";
import { clampStep, STEP_EVENT, withStep } from "./url-state";
import { applyPoolEvent, idlePool, PoolEvent, PoolState } from "./pool-state";
import { livePool, POOL_CANCEL, POOL_PAUSE } from "./pool-stream";
import { poolSource } from "./pool-source";
import {
  applyExecutionEvent,
  ExecutionEvent,
  ExecutionState,
  idleExecution,
} from "./execution-state";
import { liveExecution } from "./execution-stream";

const Message = UiSchema.TaggedEnum({
  ClickedNext: {},
  ClickedPrevious: {},
  SelectedStep: { index: Schema.Int },
  RestoredStep: { index: Schema.Int },
  ClickedCopy: {},
  CopiedCode: {},
  FailedCopy: {},
  ToggledFocus: {},
  ExitedFocus: {},
  ShowedType: { key: Schema.String },
  HidType: { key: Schema.String },
  RunProgressed: { key: Schema.String, event: RunEvent },
  TraceProgressed: { key: Schema.String, event: TraceEvent },
  ExecutionProgressed: { key: Schema.String, event: ExecutionEvent },
  ClickedResetExecution: {},
  PoolProgressed: { key: Schema.String, event: PoolEvent },
  SelectedPoolLimit: { value: Schema.Literals([1, 2, 3, 4]) },
  ClickedCancelPool: {},
  ClickedResetPool: {},
  ClickedPausePool: {},
  ClickedRunAgain: {},
  ClickedPlay: {},
  PointedTrace: { key: Schema.String },
  ClearedPhase: {},
});

const go = (
  frames: ReadonlyArray<Frame>,
  model: { readonly index: number; readonly nonce: number },
  index: number,
) => (index === model.index ? { index } : enterStep(frames, index, model.nonce + 1));

const traceOf = (frame: Frame | undefined, key: string) =>
  frame?.trace ? idleTrace(key, frame.trace.scenario) : null;

const enterStep = (
  frames: ReadonlyArray<Frame>,
  index: number,
  nonce: number,
  playing = false,
) => ({
  index,
  nonce,
  playing,
  run: frames[index]?.run ? idleRun(`${index}:${nonce}`) : null,
  trace: traceOf(frames[index], `${index}:${nonce}`),
  execution: frames[index]?.execution ? idleExecution(`${index}:${nonce}`) : null,
  pool: frames[index]?.pool ? idlePool(`${index}:${nonce}`, frames[index].pool.concurrency) : null,
  tracePointed: null,
});

export class CopyCode extends Command.Service<CopyCode>()("walkthrough/CopyCode", {
  args: { code: Schema.String },
  success: Message,
}) {
  static readonly layer = this.toLayer(
    Effect.succeed(({ code }) =>
      Effect.tryPromise(() => navigator.clipboard.writeText(code)).pipe(
        Effect.match({
          onSuccess: () => Message.CopiedCode(),
          onFailure: () => Message.FailedCopy(),
        }),
      ),
    ),
  );
}

export class SyncStepUrl extends Command.Service<SyncStepUrl>()("walkthrough/SyncStepUrl", {
  args: { index: Schema.Int },
}) {
  static readonly layer = this.toLayer(
    Effect.succeed(({ index }) =>
      Effect.sync(() => {
        const next = withStep(location.href, index);
        if (next !== location.href) {
          history.pushState(history.state, "", next);
        }
      }),
    ),
  );
}

export class CancelPool extends Command.Service<CancelPool>()("walkthrough/CancelPool", {
  args: { key: Schema.String },
}) {
  static readonly layer = this.toLayer(
    Effect.succeed(({ key }) =>
      Effect.sync(() => {
        document.dispatchEvent(new CustomEvent(POOL_CANCEL, { detail: key }));
      }),
    ),
  );
}

export class PausePool extends Command.Service<PausePool>()("walkthrough/PausePool", {
  args: { key: Schema.String },
}) {
  static readonly layer = this.toLayer(
    Effect.succeed(({ key }) =>
      Effect.sync(() => {
        document.dispatchEvent(new CustomEvent(POOL_PAUSE, { detail: key }));
      }),
    ),
  );
}

export const PlayerProps = Schema.Struct({
  ...Walkthrough.fields,
  start: Schema.optional(Schema.Int),
  presentation: Schema.optional(Schema.Boolean),
  typeDismissEvent: Schema.optional(Schema.String),
  series: Schema.optional(SeriesNav),
});

export const CodeWalkthroughNoDeps = Html.component({
  name: "CodeWalkthrough",
  props: PlayerProps,
  model: Schema.Struct({
    index: Schema.Int,
    copy: Schema.Literals(["Idle", "Copied", "Failed"]),
    expanded: Schema.Boolean,
    hover: Schema.NullOr(Schema.String),
    nonce: Schema.Int,
    run: Schema.NullOr(RunState),
    trace: Schema.NullOr(TraceState),
    execution: Schema.NullOr(ExecutionState),
    pool: Schema.NullOr(PoolState),
    tracePointed: Schema.NullOr(Schema.String),
    playing: Schema.Boolean,
  }),
  message: Message,
}).make({
  init: ($) => ({
    ...enterStep($.props.frames, clampStep($.props.start ?? 0, $.props.frames.length), 0),
    copy: "Idle",
    expanded: false,
    hover: null,
  }),
  update: {
    ClickedNext: ($) => {
      const index = clampStep($.model.index + 1, $.props.frames.length);
      return $.evolve({ ...go($.props.frames, $.model, index), copy: "Idle", hover: null }).run(
        SyncStepUrl.make({ index }),
      );
    },
    ClickedPrevious: ($) => {
      const index = clampStep($.model.index - 1, $.props.frames.length);
      return $.evolve({ ...go($.props.frames, $.model, index), copy: "Idle", hover: null }).run(
        SyncStepUrl.make({ index }),
      );
    },
    SelectedStep: ($, { index: requested }) => {
      const index = clampStep(requested, $.props.frames.length);
      return $.evolve({ ...go($.props.frames, $.model, index), copy: "Idle", hover: null }).run(
        SyncStepUrl.make({ index }),
      );
    },
    RestoredStep: ($, { index }) =>
      $.evolve({
        ...go($.props.frames, $.model, clampStep(index, $.props.frames.length)),
        copy: "Idle",
        hover: null,
      }),
    RunProgressed: ($, { key, event }) =>
      $.model.run?.key === key ? $.evolve({ run: applyRunEvent($.model.run, event) }) : $.model,
    TraceProgressed: ($, { key, event }) =>
      $.model.trace?.key === key
        ? $.evolve({ trace: applyTraceEvent($.model.trace, event) })
        : $.model,
    ExecutionProgressed: ($, { key, event }) =>
      $.model.execution?.key === key
        ? $.evolve({ execution: applyExecutionEvent($.model.execution, event) })
        : $.model,
    ClickedResetExecution: ($) =>
      $.model.execution
        ? $.evolve(enterStep($.props.frames, $.model.index, $.model.nonce + 1))
        : $.model,
    PoolProgressed: ($, { key, event }) =>
      $.model.pool?.key === key ? $.evolve({ pool: applyPoolEvent($.model.pool, event) }) : $.model,
    SelectedPoolLimit: ($, { value }) => {
      const nonce = $.model.nonce + 1;
      return $.model.pool
        ? $.evolve({
            nonce,
            pool: idlePool(`${$.model.index}:${nonce}`, value),
            playing: true,
            tracePointed: null,
          })
        : $.model;
    },
    ClickedCancelPool: ($) =>
      $.model.pool ? $.run(CancelPool.make({ key: $.model.pool.key })) : $.model,
    ClickedResetPool: ($) => {
      if (!$.model.pool) {
        return $.model;
      }
      const nonce = $.model.nonce + 1;
      return $.evolve({
        nonce,
        pool: idlePool(`${$.model.index}:${nonce}`, $.model.pool.concurrency),
        playing: false,
        tracePointed: null,
      });
    },
    ClickedPausePool: ($) =>
      $.model.pool ? $.run(PausePool.make({ key: $.model.pool.key })) : $.model,
    ClickedRunAgain: ($) => {
      if ($.model.pool) {
        const nonce = $.model.nonce + 1;
        return $.evolve({
          nonce,
          pool: idlePool(`${$.model.index}:${nonce}`, $.model.pool.concurrency),
          tracePointed: null,
          playing: true,
        });
      }
      return $.model.run || $.model.trace || $.model.execution
        ? $.evolve(enterStep($.props.frames, $.model.index, $.model.nonce + 1, true))
        : $.model;
    },
    ClickedPlay: ($) => $.evolve({ playing: true }),
    PointedTrace: ($, { key }) => $.evolve({ tracePointed: key }),
    ClearedPhase: ($) =>
      $.model.tracePointed === null ? $.model : $.evolve({ tracePointed: null }),
    ShowedType: ($, { key }) => $.evolve({ hover: key }),
    HidType: ($, { key }) => ($.model.hover === key ? $.evolve({ hover: null }) : $.model),
    ClickedCopy: ($) =>
      $.run(
        CopyCode.make({
          code: poolSource(
            $.props.frames[$.model.index] ?? $.props.frames[0],
            $.model.pool?.concurrency,
          ).code,
        }),
      ),
    CopiedCode: ($) => $.evolve({ copy: "Copied" }),
    FailedCopy: ($) => $.evolve({ copy: "Failed" }),
    ToggledFocus: ($) => $.evolve({ expanded: !$.model.expanded }),
    ExitedFocus: ($) => $.evolve({ expanded: false }),
  },
  view: (h, model) => {
    const props = h.props;
    const frame = poolSource(props.frames[model.index] ?? props.frames[0], model.pool?.concurrency);
    const typeText = hoverText(frame, model.hover);
    const hasCode = frame.lines.length > 0;
    const run = frame.run ? model.run : null;
    const trace = frame.trace ? model.trace : null;
    const pool = frame.pool ? model.pool : null;
    const execution = frame.execution ? model.execution : null;
    const target = activeTarget(run);
    let outcome: "pending" | "confirmed" | "unexpected" | null = null;
    if (frame.run) {
      if (!run?.settled) {
        outcome = "pending";
      } else {
        outcome = meetsExpectation(run, frame.run.expect) ? "confirmed" : "unexpected";
      }
    }
    const paneState: PaneState = {
      step: model.index + 1,
      copy: model.copy,
      expanded: model.expanded,
      presentation: props.presentation === true,
      run,
      trace,
      pool,
      tracePointed: model.tracePointed,
      target,
      playing: model.playing,
      execution,
    };
    const messages = paneMessages(h, {
      copy: Message.ClickedCopy(),
      toggle: Message.ToggledFocus(),
      pool: {
        point: (key) => Message.PointedTrace({ key }),
        clear: Message.ClearedPhase(),
        limit: (value) => Message.SelectedPoolLimit({ value }),
      },
      trace: {
        point: (key) => Message.PointedTrace({ key }),
        clear: Message.ClearedPhase(),
      },
      hover: {
        active: model.hover,
        show: (key) => Message.ShowedType({ key }),
        hide: (key) => Message.HidType({ key }),
      },
    });
    const transport = transportFor(model.playing, run, trace, pool, frame.pool, execution);
    const demos = demoViews(h, frame, paneState, messages, transport);
    const showMap = !hasCode && props.presentation === true;
    const select = (index: number) => Message.SelectedStep({ index });
    return h.section
      .class(
        [
          "code-walkthrough",
          model.expanded && "is-expanded",
          props.presentation && "is-presentation",
          !hasCode && !showMap && "is-text-only",
          showMap && "has-map",
          demos.length > 0 && "has-run",
          pool && "has-pool",
        ]
          .filter(Boolean)
          .join(" "),
      )
      .attr("tabindex", "0")
      .attr("aria-label", props.title)
      .on(
        "keydown",
        ({ key, alt, ctrl, meta, editable }) => {
          if (alt || ctrl || meta || editable) {
            return undefined;
          }
          if (key === "ArrowRight" || key === "l") {
            return Message.ClickedNext();
          }
          if (key === "ArrowLeft" || key === "h") {
            return Message.ClickedPrevious();
          }
          if (key === " " && (run || trace || pool || execution) && !model.playing) {
            return Message.ClickedPlay();
          }
          if (key === " " && pool?.started && pool.outcome === null) {
            return Message.ClickedPausePool();
          }
          if (
            key === "r" &&
            (run?.started || trace?.started || pool?.started || execution?.started)
          ) {
            return Message.ClickedRunAgain();
          }
          if (key === "Escape" && model.hover !== null) {
            return Message.HidType({ key: model.hover });
          }
          if (key === "Escape" && model.expanded) {
            return Message.ExitedFocus();
          }
          return undefined;
        },
        { preventDefault: true },
      )
      .children(
        h.div.class("walkthrough-notes").children(
          notesView(
            h,
            frame,
            model.index,
            props.frames.length,
            {
              active: model.hover,
              show: (key) => Message.ShowedType({ key }),
              hide: (key) => Message.HidType({ key }),
            },
            outcome,
            props.frames[model.index - 1],
          ),
          ...(demos.length > 0 ? [h.div.class("walkthrough-demo").children(...demos)] : []),
          controlsView(
            h,
            props.frames,
            model.index,
            {
              previous: Message.ClickedPrevious(),
              next: Message.ClickedNext(),
              select,
            },
            `${props.typeDismissEvent ?? "walkthrough"}-steps`,
            pool ? undefined : transport,
            props.series,
          ),
        ),
        ...(hasCode ? [codePaneView(h, props, frame, paneState, messages)] : []),
        ...(showMap ? [lessonMapView(h, props.frames, model.index, select)] : []),
        h.div
          .class("walkthrough-tooltip")
          .attr("id", TOOLTIP_ID)
          .attr("role", "tooltip")
          .attr("hidden", typeText === undefined ? "" : undefined)
          .children(h.code.children(typeText ?? "")),
      );
  },
  subscriptions: ({ props, model }) => [
    ...(model.playing && model.execution && props.frames[model.index]?.execution
      ? [
          Subscription.make("live-execution", model.execution.key, (key) => {
            const execution = props.frames[model.index]?.execution;
            return execution
              ? liveExecution(execution).pipe(
                  Stream.map((event) => Message.ExecutionProgressed({ key, event })),
                )
              : Stream.empty;
          }),
        ]
      : []),
    ...(model.playing && model.pool && props.frames[model.index]?.pool
      ? [
          Subscription.make("live-pool", model.pool.key, (key) => {
            const pool = props.frames[model.index]?.pool;
            return pool && model.pool
              ? livePool(key, { ...pool, concurrency: model.pool.concurrency }).pipe(
                  Stream.map((event) => Message.PoolProgressed({ key, event })),
                )
              : Stream.empty;
          }),
        ]
      : []),
    ...(model.playing && model.run && props.frames[model.index]?.run
      ? [liveRunSubscription(model.run.key, props.frames[model.index]?.run)]
      : []),
    ...(model.playing && model.trace && props.frames[model.index]?.trace
      ? [liveTraceSubscription(model.trace.key, model.trace.scenario)]
      : []),
    HtmlSubscription.onCustomEvent(props.typeDismissEvent ?? TYPE_DISMISS_EVENT, ({ detail }) =>
      Predicate.isString(detail) ? Message.HidType({ key: detail }) : undefined,
    ),
    HtmlSubscription.onCustomEvent(STEP_EVENT, ({ detail }) =>
      Predicate.isNumber(detail) && Number.isInteger(detail)
        ? Message.RestoredStep({ index: detail })
        : undefined,
    ),
  ],
});

function transportFor(
  playing: boolean,
  run: RunState | null,
  trace: TraceState | null,
  pool: PoolState | null,
  poolRun: Frame["pool"],
  execution: ExecutionState | null,
): Transport<typeof Message.Type> {
  if (execution) {
    const reset = {
      again: execution.started ? Message.ClickedResetExecution() : undefined,
      stop: undefined,
      resetLabel: "Reset demo",
    };
    if (!playing) {
      return { ...reset, primary: { kind: "play", message: Message.ClickedPlay() } };
    }
    if (execution.outcome !== null) {
      return { ...reset, primary: { kind: "replay", message: Message.ClickedRunAgain() } };
    }
    return { ...reset, primary: { kind: "idle" } };
  }
  const started = run?.started || trace?.started || pool?.started;
  const restart = pool ? Message.ClickedResetPool() : Message.ClickedRunAgain();
  const again = started ? restart : undefined;
  const stop =
    playing &&
    pool?.started &&
    pool.outcome === null &&
    pool.cancelledAt === null &&
    poolRun?.implementation !== "unbounded"
      ? Message.ClickedCancelPool()
      : undefined;
  if (!run && !trace && !pool) {
    return { primary: { kind: "idle" }, again, stop };
  }
  if (!playing) {
    return { primary: { kind: "play", message: Message.ClickedPlay() }, again, stop };
  }
  if (pool) {
    if (pool.outcome !== null) {
      return { primary: { kind: "replay", message: Message.ClickedRunAgain() }, again, stop };
    }
    if (!pool.started) {
      return { primary: { kind: "idle" }, again, stop };
    }
    return {
      primary: { kind: pool.paused ? "resume" : "pause", message: Message.ClickedPausePool() },
      again,
      stop,
    };
  }
  return run?.settled || trace?.settled
    ? { primary: { kind: "replay", message: Message.ClickedRunAgain() }, again, stop }
    : { primary: { kind: "idle" }, again, stop };
}

function liveRunSubscription(key: string, run: Frame["run"]) {
  return Subscription.make("live-run", key, (runKey) =>
    run
      ? liveRun(run).pipe(Stream.map((event) => Message.RunProgressed({ key: runKey, event })))
      : Stream.empty,
  );
}

function liveTraceSubscription(key: string, scenario: TraceState["scenario"]) {
  return Subscription.make("live-trace", key, (traceKey) =>
    liveTrace(scenario).pipe(
      Stream.map((event) => Message.TraceProgressed({ key: traceKey, event })),
    ),
  );
}

export const CodeWalkthrough = CodeWalkthroughNoDeps.pipe(
  Component.provide(CopyCode.layer),
  Component.provide(SyncStepUrl.layer),
  Component.provide(CancelPool.layer),
  Component.provide(PausePool.layer),
);
