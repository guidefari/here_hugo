import type { Html } from "effect/ui/html";
import { traceScenarios } from "../cancellation-demo/composition";
import type { Frame } from "./schema";
import { traceSummary } from "./trace-state";
import type { TraceState } from "./trace-state";

const timestamp = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

export function cleanupRows<Msg>(h: Html.H<Msg>, frame: Frame, trace?: TraceState | null) {
  const rows = new Map<string, ReturnType<typeof row>>();
  if (!trace?.scenario.startsWith("cleanup") || !frame.trace) {
    return rows;
  }

  const cancel = traceScenarios[trace.scenario].leaveAtMs;
  const scale = Math.max((trace.leftAt ?? cancel) + 1000, trace.now);
  const percent = (ms: number) => `${(ms / scale) * 100}%`;

  function row(lane: string, start: number, end: number, label: string, running: boolean) {
    return h.span
      .class("cleanup-row")
      .attr("data-lane", lane)
      .attr("data-running", String(running))
      .children(
        h.span.attr("aria-hidden", "true").children(label ? timestamp(end) : ""),
        h.span.attr("role", "status").children(label),
        h.span
          .class("cleanup-track")
          .children(h.span.style({ left: percent(start), width: percent(end - start) })),
      );
  }

  const importing = frame.trace.focus.importing?.[0];
  const closing = frame.trace.focus["close session"]?.[0];
  if (importing) {
    const label = trace.leftAt === null ? "Importing" : "Import cancelled";
    rows.set(
      importing,
      row(
        "import",
        0,
        trace.leftAt ?? trace.now,
        trace.started ? label : "",
        trace.started && trace.leftAt === null && !trace.settled,
      ),
    );
  }
  if (closing) {
    let label = trace.leftAt === null ? "" : "Closing session · caller waits";
    if (trace.settled) {
      label =
        trace.settled.outcome === "cancelled"
          ? "Closed · caller gets the error"
          : traceSummary(trace);
    }
    rows.set(
      closing,
      row(
        "close",
        trace.leftAt ?? trace.now,
        trace.now,
        label,
        trace.leftAt !== null && !trace.settled,
      ),
    );
  }
  return rows;
}
