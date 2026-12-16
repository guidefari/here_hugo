import type { Html } from "effect/ui/html";
import { codeView } from "./code-view";
import type { HoverMessages } from "./code-view";
import type { RunState, RunTarget } from "./run-state";
import { runView } from "./run-view";
import { focusKey, openSegments } from "./trace-state";
import type { TraceState } from "./trace-state";
import { traceView } from "./trace-view";
import type { TraceMessages } from "./trace-view";
import type { RunMessages } from "./run-view";
import type { Frame, Walkthrough } from "./schema";
import { poolFocus } from "./pool-state";
import type { PoolState } from "./pool-state";
import { poolView } from "./pool-view";
import { playgroundHref } from "./playground-link";
import type { PoolMessages } from "./pool-view";
import type { Transport } from "./controls-view";

export interface PaneState {
  readonly copy: "Idle" | "Copied" | "Failed";
  readonly expanded: boolean;
  readonly presentation: boolean;
  readonly run: RunState | null;
  readonly trace: TraceState | null;
  readonly pool: PoolState | null;
  readonly tracePointed: string | null;
  readonly target: RunTarget | null;
  readonly playing: boolean;
  readonly variant: boolean;
}

export interface PaneMessages<Msg> {
  readonly copy: Msg;
  readonly toggle: Msg;
  readonly variant: (value: boolean) => Msg;
  readonly hover: HoverMessages<Msg>;
  readonly run: RunMessages<Msg>;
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
  const run = frame.run && state.run;
  const trace = frame.trace && state.trace;
  const controls = { playing: state.playing };
  return [
    ...(run ? [runView(h, run, state.target, messages.run, controls)] : []),
    ...(trace && !trace.scenario.startsWith("cleanup")
      ? [traceView(h, trace, traceActiveKeys(frame, state), messages.trace, controls)]
      : []),
    ...(state.pool && frame.pool
      ? [poolView(h, state.pool, frame.pool, state.tracePointed, messages.pool, transport)]
      : []),
  ];
}

function variantTabs<Msg>(
  h: Html.H<Msg>,
  primary: string,
  alternative: string,
  active: boolean,
  select: (value: boolean) => Msg,
) {
  const tab = (label: string, value: boolean) =>
    h.button
      .key(label)
      .class("walkthrough-variant-tab")
      .attr("type", "button")
      .attr("aria-pressed", active === value ? "true" : "false")
      .on("click", select(value))
      .children(label);
  return h.div
    .class("walkthrough-variant-tabs")
    .attr("role", "group")
    .attr("aria-label", "Which code to run")
    .children(tab(primary, false), tab(alternative, true));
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
  const stepIndex = walkthrough.frames.findIndex((entry) => entry.title === frame.title);
  const step = stepIndex === -1 ? undefined : stepIndex + 1;
  return h.div
    .class(
      ["walkthrough-code-pane", (run || trace || state.pool) && "has-run"]
        .filter(Boolean)
        .join(" "),
    )
    .children(
      h.div.class("walkthrough-toolbar").children(
        ...(frame.variant === undefined
          ? []
          : [
              variantTabs(
                h,
                frame.variant.primaryLabel,
                frame.variant.label,
                state.variant,
                messages.variant,
              ),
            ]),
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
                .attr("href", playgroundHref(frame.snapshot, step))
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
      codeView(h, walkthrough, frame, messages.hover, focus, trace),
    );
}
