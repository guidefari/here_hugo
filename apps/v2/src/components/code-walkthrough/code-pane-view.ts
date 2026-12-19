import type { Html } from "effect/ui/html";
import { codeView } from "./code-view";
import { executionOutput } from "./execution-output";
import type { HoverMessages } from "./code-view";
import type { RunState, RunTarget } from "./run-state";
import { focusKey, openSegments } from "./trace-state";
import type { TraceState } from "./trace-state";
import { traceView } from "./trace-view";
import type { TraceMessages } from "./trace-view";
import type { Frame, Walkthrough } from "./schema";
import { poolFocus } from "./pool-state";
import type { PoolState } from "./pool-state";
import { poolView } from "./pool-view";
import { playgroundHref } from "./playground-link";
import type { PoolMessages } from "./pool-view";
import type { Transport } from "./controls-view";
import type { ExecutionState } from "./execution-state";

export interface PaneState {
  readonly step: number;
  readonly copy: "Idle" | "Copied" | "Failed";
  readonly expanded: boolean;
  readonly presentation: boolean;
  readonly run: RunState | null;
  readonly trace: TraceState | null;
  readonly pool: PoolState | null;
  readonly tracePointed: string | null;
  readonly target: RunTarget | null;
  readonly playing: boolean;
  readonly execution?: ExecutionState | null;
}

export interface PaneMessages<Msg> {
  readonly copy: Msg;
  readonly toggle: Msg;
  readonly hover: HoverMessages<Msg>;
  readonly trace: TraceMessages<Msg>;
  readonly pool: PoolMessages<Msg>;
}

export function paneMessages<Msg>(_h: Html.H<Msg>, messages: PaneMessages<Msg>) {
  return messages;
}

function traceActiveKeys(frame: Frame, state: PaneState): ReadonlyArray<string> {
  const trace = frame.trace && state.trace;
  if (!trace) {
    return [];
  }
  if (trace.scenario.startsWith("imports-")) {
    return ["permits"];
  }
  return state.tracePointed !== null
    ? [state.tracePointed]
    : [...new Set(openSegments(trace).map(focusKey))];
}

export function demoViews<Msg>(
  h: Html.H<Msg>,
  frame: Frame,
  state: PaneState,
  messages: PaneMessages<Msg>,
  transport: Transport<Msg>,
) {
  const trace = frame.trace && state.trace;
  const controls = { playing: state.playing };
  return [
    ...(trace?.scenario === "batch"
      ? [traceView(h, trace, traceActiveKeys(frame, state), messages.trace, controls)]
      : []),
    ...(state.pool && frame.pool
      ? [poolView(h, state.pool, frame.pool, state.tracePointed, messages.pool, transport)]
      : []),
  ];
}

export function codePaneView<Msg>(
  h: Html.H<Msg>,
  walkthrough: Walkthrough,
  frame: Frame,
  state: PaneState,
  messages: PaneMessages<Msg>,
) {
  const run = frame.run && state.run;
  const trace = frame.trace && state.trace;
  const traceActive = traceActiveKeys(frame, state);
  const traceFocus = traceActive.flatMap((key) => frame.trace?.focus[key] ?? []);
  let focus =
    frame.run && state.target
      ? (frame.run.blocks[state.target] ?? frame.run.blocks.request)
      : traceFocus.length > 0
        ? [...new Set(traceFocus)]
        : undefined;
  if (state.pool && frame.pool) {
    focus = poolFocus(state.pool, state.tracePointed).flatMap(
      (key) => frame.pool?.focus[key] ?? [],
    );
  }
  if (state.execution?.started && state.execution.outcome === null && frame.execution) {
    focus = [frame.execution.line];
  }
  return h.div
    .class(
      ["walkthrough-code-pane", (run || trace || state.pool || state.execution) && "has-run"]
        .filter(Boolean)
        .join(" "),
    )
    .children(
      h.div.class("walkthrough-toolbar").children(
        h.span.class("walkthrough-filename").children(frame.filename),
        h.span
          .class("walkthrough-copy-status")
          .attr("role", "status")
          .children(
            state.copy === "Copied" ? "Copied" : "",
            state.copy === "Failed" ? "Clipboard unavailable, select the code instead" : "",
          ),
        ...(frame.snapshot !== undefined
          ? [
              h.a
                .class("walkthrough-run-link")
                .attr("href", playgroundHref(frame.snapshot, state.step))
                .attr("target", "_blank")
                .attr("rel", "noopener")
                .attr("aria-label", "Run this code in the playground (opens in a new tab)")
                .children("Run this ↗"),
            ]
          : []),
        h.button.attr("type", "button").on("click", messages.copy).children("Copy code"),
        ...(!state.presentation
          ? [
              h.button
                .class("walkthrough-focus-toggle")
                .attr("type", "button")
                .attr("aria-pressed", state.expanded ? "true" : "false")
                .on("click", messages.toggle)
                .children(state.expanded ? "Exit focus" : "Focus view"),
            ]
          : []),
      ),
      codeView(h, walkthrough, frame, messages.hover, focus, trace, run),
      ...(state.execution && frame.execution ? [executionOutput(h, state.execution)] : []),
    );
}
