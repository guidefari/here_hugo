import type { Html } from "effect/ui/html";
import { codeView } from "./code-view";
import type { HoverMessages } from "./code-view";
import type { RunState, RunTarget } from "./run-state";
import { runView } from "./run-view";
import { focusKey, openSegments } from "./trace-state";
import type { TraceState } from "./trace-state";
import { traceView } from "./trace-view";
import type { RunMessages } from "./run-view";
import type { Frame, Walkthrough } from "./schema";

export function codePaneView<Msg>(
  h: Html.H<Msg>,
  walkthrough: Walkthrough,
  frame: Frame,
  state: {
    readonly copy: "Idle" | "Copied" | "Failed";
    readonly expanded: boolean;
    readonly presentation: boolean;
    readonly run: RunState | null;
    readonly trace: TraceState | null;
    readonly target: RunTarget | null;
  },
  messages: {
    readonly copy: Msg;
    readonly toggle: Msg;
    readonly again: Msg;
    readonly hover: HoverMessages<Msg>;
    readonly run: RunMessages<Msg>;
  },
) {
  const run = frame.run && state.run;
  const trace = frame.trace && state.trace;
  const traceFocus = trace
    ? openSegments(trace).flatMap((segment) => frame.trace?.focus[focusKey(segment)] ?? [])
    : [];
  const focus =
    frame.run && state.target
      ? (frame.run.blocks[state.target] ?? frame.run.blocks.request)
      : traceFocus.length > 0
        ? [...new Set(traceFocus)]
        : undefined;
  return h.div
    .class(["walkthrough-code-pane", (run || trace) && "has-run"].filter(Boolean).join(" "))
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
        ...(run || trace
          ? [
              h.button
                .class("walkthrough-run-again")
                .attr("type", "button")
                .attr("aria-keyshortcuts", "r")
                .attr("disabled", (run || trace)?.started ? undefined : "")
                .on("click", messages.again)
                .children("Run again"),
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
      codeView(h, walkthrough, frame, messages.hover, focus),
      ...(run ? [runView(h, run, state.target, messages.run)] : []),
      ...(trace ? [traceView(h, trace)] : []),
    );
}
