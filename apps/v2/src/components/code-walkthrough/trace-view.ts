import type { Html } from "effect/ui/html";
import { traceScenarios } from "../cancellation-demo/composition";
import { formatDuration } from "./run-state";
import { traceSummary } from "./trace-state";
import type { TraceSegment, TraceState } from "./trace-state";

export const TRACE_SCALE_MS = 6000;

const percent = (ms: number) => `${Math.min(100, Math.max(0, (ms / TRACE_SCALE_MS) * 100))}%`;

function segmentLabel(segment: TraceSegment) {
  if (segment.kind === "wait") {
    return segment.interrupted ? "wait cancelled" : "wait";
  }
  if (segment.interrupted) {
    return "interrupted";
  }
  return segment.end === null ? "running" : "done";
}

function laneView<Msg>(h: Html.H<Msg>, trace: TraceState, lane: string) {
  const segments = trace.segments.filter((segment) => segment.lane === lane);
  return h.div.class("walkthrough-run-lane is-work").children(
    ...segments.map((segment, index) =>
      h.span
        .key(`${lane}-${index}`)
        .class(
          [
            "walkthrough-run-segment",
            segment.kind === "wait" && "is-wait",
            segment.end === null && "is-open",
            segment.interrupted && "is-interrupted",
          ]
            .filter(Boolean)
            .join(" "),
        )
        .style({
          left: percent(segment.start),
          width: percent(Math.max(0, (segment.end ?? trace.now) - segment.start)),
        })
        .children(h.span.children(segmentLabel(segment))),
    ),
    ...(trace.settled && segments.length === 0
      ? [h.span.key("never").class("walkthrough-trace-never").children("never started")]
      : []),
  );
}

export function traceView<Msg>(h: Html.H<Msg>, trace: TraceState) {
  const end = trace.settled?.at ?? trace.now;
  const callerEnd = trace.leftAt ?? end;
  const rows = trace.lanes.length + 1;
  return h.div
    .class(["walkthrough-run is-trace", trace.settled ? "is-settled" : "is-running"].join(" "))
    .attr("role", "group")
    .attr("aria-label", "Live run")
    .children(
      h.p
        .class("walkthrough-run-status")
        .attr("role", "status")
        .attr("aria-live", "polite")
        .children(traceSummary(trace)),
      h.div
        .class("walkthrough-run-plot")
        .style({ gridTemplateRows: `repeat(${rows}, 1.6rem) 1rem` })
        .children(
          h.span.class("walkthrough-run-label").attr("aria-hidden", "true").children("screen"),
          h.div.class("walkthrough-run-lane is-caller").children(
            ...(trace.started
              ? [
                  h.span
                    .class("walkthrough-run-caller")
                    .style({ width: percent(callerEnd) })
                    .children("open"),
                ]
              : []),
          ),
          ...trace.lanes.flatMap((lane) => [
            h.span.key(`label-${lane}`).class("walkthrough-run-label").children(lane),
            laneView(h, trace, lane),
          ]),
          ...(trace.leftAt === null
            ? []
            : [
                h.span
                  .key("leave-rule")
                  .class("walkthrough-run-rule")
                  .attr("aria-hidden", "true")
                  .style({ left: percent(trace.leftAt), gridRow: `1 / ${rows + 1}` })
                  .children(h.span.children(`user left · ${formatDuration(trace.leftAt)}`)),
              ]),
          h.span
            .class("walkthrough-run-axis")
            .attr("aria-hidden", "true")
            .style({ gridRow: String(rows + 1) })
            .children(
              ...[0, 2000, 4000].map((ms) =>
                h.span
                  .key(String(ms))
                  .style({ left: percent(ms) })
                  .children(`${ms / 1000}s`),
              ),
            ),
        ),
      h.p.class("walkthrough-run-note").children(traceScenarios[trace.scenario].note),
    );
}
