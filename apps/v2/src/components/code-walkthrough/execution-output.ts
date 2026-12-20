import type { Html } from "effect/ui/html";
import type { ExecutionState } from "./execution-state";

export function executionOutput<Msg>(h: Html.H<Msg>, execution: ExecutionState) {
  const step = execution.framing;
  if (step && execution.outcome !== "failed") {
    return h.div
      .class("execution-output framing-output")
      .attr("role", "status")
      .attr("aria-atomic", "true")
      .children(
        h.div
          .class("execution-output-heading")
          .children(
            h.span.children(`Read ${step.read}`),
            h.span.class("execution-output-status").children(step.status),
          ),
        h.div
          .class("framing-input")
          .children(
            h.span.children(step.previous),
            h.span.class("framing-incoming").children(step.incoming),
            ...(!step.previous && !step.incoming ? [h.span.children("No pending text")] : []),
          ),
        h.div
          .class("framing-reply")
          .children(
            h.span.children("Chat"),
            h.span.key(step.answer).children(step.answer || "Waiting for the first words…"),
          ),
      );
  }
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
