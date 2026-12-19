import type { Html } from "effect/ui/html";
import type { ExecutionState } from "./execution-state";

export function executionOutput<Msg>(h: Html.H<Msg>, execution: ExecutionState) {
  let status = "Press Play to run";
  if (execution.started) {
    status = "Running…";
  }
  if (execution.outcome === "completed") {
    status = "Finished";
  }
  if (execution.outcome === "failed") {
    status = "Failed";
  }
  return h.div
    .class("execution-output")
    .attr("data-started", String(execution.started))
    .attr("data-running", String(execution.started && execution.outcome === null))
    .children(
      h.div
        .class("execution-output-heading")
        .children(
          h.span.children("Output"),
          h.span.class("execution-output-status").attr("role", "status").children(status),
        ),
      h.span
        .class("execution-output-lines")
        .attr("role", "log")
        .attr("aria-label", "Demo output")
        .attr("aria-relevant", "additions")
        .attr("tabindex", "0")
        .children(
          execution.lines.map((line, index) =>
            h.span.key(String(index)).class("execution-output-line").children(line),
          ),
        ),
    );
}
