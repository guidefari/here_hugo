import type { Html } from "effect/ui/html";
import { traceScenarios } from "../cancellation-demo/composition";
import type { Frame } from "./schema";
import { formatDuration } from "./run-state";
import type { RunState, Segment } from "./run-state";
import { focusKey, traceSummary } from "./trace-state";
import type { TraceState, TraceSegment } from "./trace-state";
import { permitView } from "./permit-view";
import type { ExecutionState } from "./execution-state";
import { executionOutput } from "./execution-output";

interface Span {
  readonly start: number;
  readonly end: number | null;
  readonly interrupted: boolean;
}

function requestLabel(segment: Segment) {
  if (segment.aborted) {
    return "Aborted";
  }
  if (segment.status !== null) {
    return String(segment.status);
  }
  return `Request ${segment.attempt}`;
}

function waitLabel(run: RunState, wait: Span) {
  if (wait.interrupted) {
    return "Wait cancelled";
  }
  if (wait.end === null) {
    return run.leftAt === null ? "Waiting" : "Still waiting";
  }
  if (run.settled?.outcome === "cancelled" && run.leftAt !== null) {
    return `Stopped +${formatDuration(wait.end - run.leftAt)}`;
  }
  return "Wait finished";
}

function traceLabel(lane: string, segments: ReadonlyArray<TraceSegment>, trace: TraceState) {
  const last = segments.at(-1);
  if (trace.scenario.startsWith("page-")) {
    if (!last) {
      if (trace.settled) {
        return "Never started";
      }
      return trace.started && lane === "reviews" ? "Waiting" : "";
    }
    if (last.failed) {
      return "Failed";
    }
    if (last.interrupted) {
      return "Interrupted";
    }
    return last.end === null ? "Loading" : "Loaded";
  }
  if (!last) {
    return trace.settled ? "Not started" : "";
  }
  if (last.interrupted) {
    return last.kind === "wait" ? "Wait cancelled" : "Cancelled";
  }
  if (last.end !== null) {
    return lane === "products" ? `Loaded ×${segments.length}` : "Done";
  }
  if (lane === "products:wait") {
    return "Waiting";
  }
  if (lane === "products") {
    return `Refresh ${segments.length}`;
  }
  if (lane === "readExport") {
    return "Reading";
  }
  if (lane === "validateTracks") {
    return "Validating";
  }
  return "Saving";
}

export function executionRows<Msg>(
  h: Html.H<Msg>,
  frame: Frame,
  run?: RunState | null,
  trace?: TraceState | null,
  execution?: ExecutionState | null,
) {
  const rows = new Map<string, ReturnType<typeof row>>();
  if (execution && frame.execution) {
    rows.set(frame.execution.line, executionOutput(h, execution));
  }
  const now = run?.now ?? trace?.now ?? 0;
  const left = run?.leftAt ?? trace?.leftAt ?? null;
  const cleanup = trace?.scenario.startsWith("cleanup");
  let scale = 7200;
  if (trace) {
    const scenario = traceScenarios[trace.scenario];
    scale =
      cleanup && scenario.leaveAtMs !== null
        ? (left ?? scenario.leaveAtMs) + 1000
        : scenario.scaleMs;
  }
  const percent = (ms: number) => `${(ms / Math.max(scale, now)) * 100}%`;

  function row(lane: string, spans: ReadonlyArray<Span>, label: string) {
    const last = spans.at(-1);
    const end = last?.end ?? now;
    const departed =
      left !== null &&
      !cleanup &&
      spans.some((span) => span.start <= left && (span.end ?? now) >= left);
    let status = label;
    if (departed) {
      const when = last?.interrupted ? "User left" : `Left at ${formatDuration(left)}`;
      status = `${when} · ${label}`;
    }
    return h.span
      .class(cleanup ? "execution-row is-cleanup" : "execution-row")
      .attr("data-page-request", trace?.scenario.startsWith("page-") ? "" : undefined)
      .attr("data-lane", lane)
      .attr("data-running", String(last?.end === null))
      .children(
        h.span.attr("aria-hidden", "true").children(last ? formatDuration(end) : ""),
        h.span.attr("role", "status").children(status),
        h.span.class("execution-track").children(
          spans.map((span) =>
            h.span
              .class("execution-segment")
              .attr("data-interrupted", String(span.interrupted))
              .style({ left: percent(span.start), width: percent((span.end ?? now) - span.start) }),
          ),
          ...(departed ? [h.span.class("execution-marker").style({ left: percent(left) })] : []),
        ),
      );
  }

  if (run && frame.run) {
    const requests = run.segments.filter((s) => s.kind === "request");
    const wait = run.segments.find((s) => s.kind === "wait");
    const requestLine = frame.run.blocks.request[0];
    const waitLine = frame.run.blocks.wait?.[0];
    if (requestLine) {
      const spans = requests.map((s) => ({ ...s, interrupted: s.aborted }));
      rows.set(requestLine, row("request", spans, requests.map(requestLabel).join(" → ")));
    }
    if (waitLine) {
      const interrupted =
        run.settled?.outcome === "cancelled" && frame.run.example !== "fetch-only";
      const span = wait && { ...wait, interrupted };
      rows.set(waitLine, row("wait", span ? [span] : [], span ? waitLabel(run, span) : ""));
    }
  }
  if (!trace || !frame.trace || trace.scenario === "batch") {
    return rows;
  }
  if (trace.scenario.startsWith("imports-")) {
    const line = frame.trace.focus.permits?.[0];
    if (line) {
      rows.set(line, permitView(h, trace));
    }
    return rows;
  }
  if (cleanup) {
    const importing = frame.trace.focus.importing?.[0];
    const closing = frame.trace.focus["close session"]?.[0];
    if (importing) {
      const spans = trace.started
        ? [{ start: 0, end: left ?? trace.settled?.at ?? null, interrupted: left !== null }]
        : [];
      const label = left === null ? "Importing" : "Import cancelled";
      rows.set(importing, row("import", spans, trace.started ? label : ""));
    }
    if (closing) {
      const spans =
        left === null ? [] : [{ start: left, end: trace.settled?.at ?? null, interrupted: false }];
      let label = left === null ? "" : "Closing session · caller waits";
      if (trace.settled) {
        label =
          trace.settled.outcome === "cancelled"
            ? "Closed · caller gets the error"
            : traceSummary(trace);
      }
      rows.set(closing, row("close", spans, label));
    }
    return rows;
  }
  for (const [lane, [line]] of Object.entries(frame.trace.focus)) {
    if (!line) {
      continue;
    }
    const spans = trace.segments.filter((s) => focusKey(s) === lane);
    rows.set(line, row(lane, spans, traceLabel(lane, spans, trace)));
  }
  return rows;
}
