import type { Html } from "effect/ui/html";
import { traceScenarios } from "../cancellation-demo/composition";
import { formatDuration } from "./run-state";
import { runStatusLine } from "./run-view";
import type { RunControls } from "./run-view";
import { focusKey, traceSummary } from "./trace-state";
import type { TraceSegment, TraceState } from "./trace-state";

export interface TraceMessages<Msg> {
  readonly point: (key: string) => Msg;
  readonly clear: Msg;
}

function segmentLabel(segment: TraceSegment) {
  if (segment.kind === "wait") {
    return segment.interrupted ? "wait cancelled" : "wait";
  }
  if (segment.interrupted) {
    return "interrupted";
  }
  return segment.end === null ? "running" : "done";
}

function segmentDescription(segment: TraceSegment, now: number) {
  const span = `${formatDuration(segment.start)} to ${segment.end === null ? "now" : formatDuration(segment.end ?? now)}`;
  return `${segment.lane} ${segmentLabel(segment)}, ${span}`;
}

const pointable = <Msg>(
  element: Html.H<Msg>["button"],
  key: string,
  messages: TraceMessages<Msg>,
) =>
  element
    .attr("type", "button")
    .on("pointerenter", ({ pointerType }) =>
      pointerType === "mouse" ? messages.point(key) : undefined,
    )
    .on("pointerleave", ({ pointerType }) => (pointerType === "mouse" ? messages.clear : undefined))
    .on("focus", messages.point(key))
    .on("blur", messages.clear);

export function traceView<Msg>(
  h: Html.H<Msg>,
  trace: TraceState,
  active: ReadonlyArray<string>,
  messages: TraceMessages<Msg>,
  controls: RunControls,
) {
  const scale = traceScenarios[trace.scenario].scaleMs;
  const percent = (ms: number) => `${Math.min(100, Math.max(0, (ms / scale) * 100))}%`;
  const end = trace.settled?.at ?? trace.now;
  const cleanup = trace.scenario.startsWith("cleanup");
  const callerEnd = cleanup ? end : (trace.leftAt ?? end);
  const rows = trace.lanes.length + 1;
  const ticks = Array.from({ length: Math.floor(scale / 2000) + 1 }, (_, index) => index * 2000);

  const laneView = (lane: string) => {
    const segments = trace.segments.filter((segment) => segment.lane === lane);
    return h.div.class("walkthrough-run-lane is-work").children(
      ...segments.map((segment, index) => {
        const key = focusKey(segment);
        return pointable(h.button, key, messages)
          .key(`${lane}-${index}`)
          .class(
            [
              "walkthrough-run-segment",
              segment.kind === "wait" && "is-wait",
              segment.end === null && "is-open",
              segment.interrupted && "is-interrupted",
              active.includes(key) && "is-active",
            ]
              .filter(Boolean)
              .join(" "),
          )
          .attr("aria-label", segmentDescription(segment, trace.now))
          .style({
            left: percent(segment.start),
            width: percent(Math.max(0, (segment.end ?? trace.now) - segment.start)),
          })
          .children(h.span.children(segmentLabel(segment)));
      }),
      ...(trace.settled && segments.length === 0
        ? [
            pointable(h.button, lane, messages)
              .key("never")
              .class(
                ["walkthrough-trace-never", active.includes(lane) && "is-active"]
                  .filter(Boolean)
                  .join(" "),
              )
              .attr("aria-label", `${lane} never started`)
              .children("never started"),
          ]
        : []),
    );
  };

  return h.div
    .class(["walkthrough-run is-trace", trace.settled ? "is-settled" : "is-running"].join(" "))
    .attr("role", "group")
    .attr("aria-label", "Live run")
    .children(
      runStatusLine(h, traceSummary(trace), controls.playing),
      h.div
        .class("walkthrough-run-plot")
        .style({ gridTemplateRows: `repeat(${rows}, 1.6rem) 1rem` })
        .children(
          h.span
            .class("walkthrough-run-label")
            .attr("aria-hidden", "true")
            .children(cleanup ? "caller" : "screen"),
          h.div.class("walkthrough-run-lane is-caller").children(
            ...(trace.started
              ? [
                  h.span
                    .class("walkthrough-run-caller")
                    .style({ width: percent(callerEnd) })
                    .children(cleanup ? "waiting" : "open"),
                ]
              : []),
          ),
          ...trace.lanes.flatMap((lane) => [
            h.span.key(`label-${lane}`).class("walkthrough-run-label").children(lane),
            laneView(lane),
          ]),
          ...(trace.leftAt === null
            ? []
            : [
                h.span
                  .key("leave-rule")
                  .class(
                    cleanup ? "walkthrough-run-rule is-cleanup-cancel" : "walkthrough-run-rule",
                  )
                  .attr("aria-hidden", "true")
                  .style({ left: percent(trace.leftAt), gridRow: `1 / ${rows + 1}` })
                  .children(
                    h.span.children(
                      `${cleanup ? "cancelled" : "user left"} · ${formatDuration(trace.leftAt)}`,
                    ),
                  ),
              ]),
          ...(cleanup && trace.settled !== null
            ? [
                h.span
                  .class("walkthrough-run-rule is-cleanup-return")
                  .attr("aria-hidden", "true")
                  .style({ left: percent(trace.settled.at), gridRow: `1 / ${rows + 1}` })
                  .children(h.span.children(`returned · ${formatDuration(trace.settled.at)}`)),
              ]
            : []),
          h.span
            .class("walkthrough-run-axis")
            .attr("aria-hidden", "true")
            .style({ gridRow: String(rows + 1) })
            .children(
              ...ticks.map((ms) =>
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
