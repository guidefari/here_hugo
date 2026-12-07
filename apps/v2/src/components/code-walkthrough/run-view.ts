import type { Html } from "effect/ui/html";
import { formatDuration, runSummary, segmentTarget } from "./run-state";
import type { RunState, RunTarget, Segment } from "./run-state";

export const RUN_SCALE_MS = 7200;

export interface RunMessages<Msg> {
  readonly point: (target: RunTarget) => Msg;
  readonly clear: Msg;
}

export interface RunControls<Msg> {
  readonly playing: boolean;
  readonly play: Msg;
  readonly again: Msg;
}

export function runStatusLine<Msg>(h: Html.H<Msg>, status: string, playing: boolean) {
  return h.p
    .class("walkthrough-run-status")
    .attr("role", "status")
    .attr("aria-live", "polite")
    .children(playing ? status : "Read the code, then press Play.");
}

export function runButton<Msg>(h: Html.H<Msg>, started: boolean, controls: RunControls<Msg>) {
  if (!controls.playing) {
    return h.button
      .class("walkthrough-run-again is-play")
      .attr("type", "button")
      .attr("aria-label", "Play")
      .attr("aria-keyshortcuts", "Space")
      .attr("title", "Play (space)")
      .on("click", controls.play)
      .children(
        h.span.class("walkthrough-run-again-icon").attr("aria-hidden", "true").children("▶"),
        h.span.children("Play"),
      );
  }
  return h.button
    .class("walkthrough-run-again")
    .attr("type", "button")
    .attr("aria-label", "Run again")
    .attr("aria-keyshortcuts", "r")
    .attr("title", "Run again (r)")
    .attr("disabled", started ? undefined : "")
    .on("click", controls.again)
    .children(
      h.span.class("walkthrough-run-again-icon").attr("aria-hidden", "true").children("↻"),
      h.span.children("Run again"),
    );
}

export function runHead<Msg>(
  h: Html.H<Msg>,
  status: string,
  started: boolean,
  controls: RunControls<Msg>,
) {
  return h.div
    .class("walkthrough-run-head")
    .children(runStatusLine(h, status, controls.playing), runButton(h, started, controls));
}

const percent = (ms: number) => `${Math.min(100, Math.max(0, (ms / RUN_SCALE_MS) * 100))}%`;

function segmentLabel(segment: Segment) {
  if (segment.kind === "wait") {
    return "wait";
  }
  if (segment.aborted) {
    return `#${segment.attempt} aborted`;
  }
  return segment.status === null
    ? `#${segment.attempt}`
    : `#${segment.attempt} · ${segment.status}`;
}

function segmentDescription(segment: Segment, now: number) {
  const end = segment.end ?? now;
  const span = `${formatDuration(segment.start)} to ${segment.end === null ? "now" : formatDuration(end)}`;
  if (segment.kind === "wait") {
    return `Retry wait, ${span}`;
  }
  let result = ", in flight";
  if (segment.aborted) {
    result = ", aborted";
  } else if (segment.status !== null) {
    result = `, HTTP ${segment.status}`;
  }
  return `Request ${segment.attempt}${result}, ${span}`;
}

export function runView<Msg>(
  h: Html.H<Msg>,
  run: RunState,
  target: RunTarget | null,
  messages: RunMessages<Msg>,
  controls: RunControls<Msg>,
) {
  const end = run.settled?.at ?? run.now;
  const callerEnd = run.leftAt ?? end;
  return h.div
    .class(["walkthrough-run", run.settled ? "is-settled" : "is-running"].join(" "))
    .attr("role", "group")
    .attr("aria-label", "Live run")
    .children(
      runHead(h, runSummary(run), run.started, controls),
      h.div.class("walkthrough-run-plot").children(
        h.span.class("walkthrough-run-label").attr("aria-hidden", "true").children("screen"),
        h.div.class("walkthrough-run-lane is-caller").children(
          ...(run.started
            ? [
                h.span
                  .class("walkthrough-run-caller")
                  .style({ width: percent(callerEnd) })
                  .children("open"),
              ]
            : []),
        ),
        h.span.class("walkthrough-run-label").attr("aria-hidden", "true").children("work"),
        h.div.class("walkthrough-run-lane is-work").children(
          ...(run.leftAt !== null && end > run.leftAt
            ? [
                h.span
                  .key("after-leave")
                  .class("walkthrough-run-after")
                  .attr("aria-hidden", "true")
                  .style({ left: percent(run.leftAt), width: percent(end - run.leftAt) }),
              ]
            : []),
          ...run.segments.map((segment) => {
            const open = segment.end === null && run.settled === null;
            const stop = segment.end ?? run.now;
            const active =
              target !== null &&
              target !== "completed" &&
              target !== "cancelled" &&
              segmentTarget(segment) === target;
            return h.button
              .key(`${segment.kind}-${segment.attempt}`)
              .class(
                [
                  "walkthrough-run-segment",
                  `is-${segment.kind}`,
                  open && "is-open",
                  active && "is-active",
                  segment.aborted && "is-aborted",
                  run.leftAt !== null && segment.start >= run.leftAt && "is-after-leave",
                ]
                  .filter(Boolean)
                  .join(" "),
              )
              .attr("type", "button")
              .attr("aria-label", segmentDescription(segment, run.now))
              .style({
                left: percent(segment.start),
                width: percent(Math.max(0, stop - segment.start)),
              })
              .on("pointerenter", ({ pointerType }) =>
                pointerType === "mouse" ? messages.point(segmentTarget(segment)) : undefined,
              )
              .on("pointerleave", ({ pointerType }) =>
                pointerType === "mouse" ? messages.clear : undefined,
              )
              .on("focus", messages.point(segmentTarget(segment)))
              .on("blur", messages.clear)
              .children(h.span.children(segmentLabel(segment)));
          }),
        ),
        ...(run.leftAt === null
          ? []
          : [
              h.span
                .key("leave-rule")
                .class("walkthrough-run-rule")
                .attr("aria-hidden", "true")
                .style({ left: percent(run.leftAt) })
                .children(h.span.children(`user left · ${formatDuration(run.leftAt)}`)),
            ]),
        h.span
          .class("walkthrough-run-axis")
          .attr("aria-hidden", "true")
          .children(
            ...[0, 2000, 4000, 6000].map((ms) =>
              h.span
                .key(String(ms))
                .style({ left: percent(ms) })
                .children(`${ms / 1000}s`),
            ),
          ),
      ),
      h.p
        .class("walkthrough-run-note")
        .children(
          "Runs live in your browser. Simulated network, real timers: each request takes 1.8s, 503 then 200.",
        ),
    );
}
