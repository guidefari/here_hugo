import type { Html } from "effect/ui/html";
import type { PoolRun, PoolState } from "./pool-state";
import { poolResult } from "./pool-state";
import { runStatusLine } from "./run-view";
import { transportView } from "./controls-view";
import type { Transport } from "./controls-view";
import { formatDuration } from "./run-state";
import { longestImportMs } from "../concurrency-demo/timing";

export interface PoolMessages<Msg> {
  readonly point: (stage: string) => Msg;
  readonly clear: Msg;
  readonly limit: (value: 1 | 2 | 3 | 4) => Msg;
}

const active = (phase: string) => phase === "fetch" || phase === "save";
const inSlot = (phase: string) => active(phase) || phase === "stopping";
const plural = (count: number) => `${count} import${count === 1 ? "" : "s"}`;
function resultGroup<Msg>(h: Html.H<Msg>, label: string, ids: ReadonlyArray<number>) {
  return h.span.children(
    h.strong.children(`${label}: `),
    ids.length === 0 ? "None" : ids.map((id) => `#${id}`).join(", "),
  );
}

const label = (phase: string) => {
  if (phase === "fetch") {
    return "fetching";
  }
  return phase === "save" ? "saving" : phase;
};
const keyFor = (phase: string) => {
  if (active(phase)) {
    return phase;
  }
  if (phase === "saved") {
    return "completed";
  }
  if (phase === "interrupted" || phase === "stopping") {
    return "cancelled";
  }
  if (phase === "failed") {
    return "failed";
  }
  return "admit";
};

function position(product: PoolState["products"][number], products: PoolState["products"]) {
  if (inSlot(product.phase)) {
    return { x: 265 + (product.slot % 4) * 66, y: 44 + Math.floor(product.slot / 4) * 68 };
  }
  const saved = product.phase === "saved";
  const index = products
    .filter((other) => !inSlot(other.phase) && (other.phase === "saved") === saved)
    .findIndex((other) => other.id === product.id);
  return { x: (saved ? 600 : 20) + (index % 4) * 32, y: 46 + Math.floor(index / 4) * 64 };
}

export function poolView<Msg>(
  h: Html.H<Msg>,
  state: PoolState,
  run: PoolRun,
  pointed: string | null,
  messages: PoolMessages<Msg>,
  transport: Transport<Msg>,
) {
  const saved = state.products.filter((product) => product.phase === "saved").length;
  const result = poolResult(state);
  const running = state.products.filter((product) => active(product.phase)).length;
  let summary = `${running} active / ${state.concurrency} slot${state.concurrency === 1 ? "" : "s"} · ${saved} / 8 saved`;
  if (state.outcome === "completed") {
    summary = `All 8 saved in ${formatDuration(state.now)}.`;
  }
  if (state.outcome === "cancelled") {
    summary = `Cancelled. ${saved} of 8 saved.`;
  }
  if (state.outcome === "failed") {
    const failed = state.products.find((product) => product.phase === "failed");
    summary = `Product ${failed?.id ?? "?"} failed; ${saved} saved.`;
  }
  const cancelledAt = state.cancelledAt;
  const savedLate =
    cancelledAt === null
      ? 0
      : state.segments.filter(
          (segment) =>
            segment.stage === "save" &&
            segment.outcome === "done" &&
            segment.end !== null &&
            segment.end > cancelledAt,
        ).length;
  if (cancelledAt !== null && savedLate > 0 && state.outcome === "cancelled") {
    summary = `Cancelled at ${formatDuration(cancelledAt)}. ${savedLate} ${savedLate === 1 ? "product was" : "products were"} saved after cancellation. The import returned at ${formatDuration(state.settledAt ?? state.now)}.`;
  } else if (cancelledAt !== null && state.outcome === null && (running > 0 || savedLate > 0)) {
    summary =
      run.implementation === "unwired"
        ? `Cancelled at ${formatDuration(cancelledAt)}. Running imports did not receive the signal…`
        : `Cancellation requested at ${formatDuration(cancelledAt)}.`;
  }
  const failure = state.segments.find((segment) => segment.outcome === "failed");
  const failedAt = failure?.end ?? null;
  const savedAfterFailure =
    failedAt === null
      ? 0
      : state.segments.filter(
          (segment) =>
            segment.stage === "save" &&
            segment.outcome === "done" &&
            segment.end !== null &&
            segment.end > failedAt,
        ).length;
  if (failure !== undefined && failedAt !== null) {
    if (state.outcome === "failed" && savedAfterFailure > 0) {
      summary = `Product ${failure.id} failed at ${formatDuration(failedAt)}. The pool reported it at ${formatDuration(state.settledAt ?? state.now)}. Other workers saved ${savedAfterFailure} more in between.`;
    } else if (state.outcome === null && running > 0 && state.now > failedAt + 300) {
      summary = `Product ${failure.id} failed at ${formatDuration(failedAt)}. Other workers are still running…`;
    }
  }
  const stoppingNow = state.products.filter((product) => product.phase === "stopping").length;
  if (state.outcome === null && stoppingNow > 0) {
    summary = `Waiting for ${plural(stoppingNow)} to stop…`;
  }
  const stopped = state.segments.filter((segment) => segment.stopping !== null);
  if (state.settledAt !== null && stopped.length > 0) {
    const late = stopped.filter(
      (segment) => segment.end === null || segment.end > (state.settledAt ?? 0),
    ).length;
    summary +=
      late === 0
        ? ` The batch ended at ${formatDuration(state.settledAt)}, after every import stopped.`
        : ` The batch ended at ${formatDuration(state.settledAt)}, while ${plural(late)} ${late === 1 ? "was" : "were"} still stopping.`;
  }
  if (state.paused) {
    summary = `Paused at ${formatDuration(state.now)}. ${summary}`;
  }
  const fullRun = Math.ceil(state.products.length / state.concurrency) * longestImportMs;
  const horizon =
    run.cancelAt === undefined
      ? fullRun
      : run.cancelAt + (run.implementation === "unwired" ? longestImportMs : 0);
  const scale =
    state.settledAt === null
      ? Math.ceil(Math.max(horizon, state.now, 1) / 1000) * 1000
      : Math.max(1, state.now);
  const percent = (ms: number) => `${Math.min(100, (ms / scale) * 100)}%`;
  const pointable = (button: Html.H<Msg>["button"], stage: string) =>
    button
      .attr("type", "button")
      .on("pointerenter", () => messages.point(stage))
      .on("pointerleave", messages.clear)
      .on("focus", messages.point(stage))
      .on("blur", messages.clear);
  return h.div
    .class("pool-experience")
    .attr("data-outcome", state.outcome ?? "running")
    .attr("data-active", String(running))
    .attr("data-saved", String(saved))
    .children(
      h.div.class("pool-controls").children(
        transportView(h, transport, true),
        h.div.class("pool-concurrency").children(
          h.span.class("pool-control-label").children("Concurrency"),
          run.implementation !== "unbounded" &&
            run.cancelAt === undefined &&
            run.fail === undefined &&
            run.limits !== false
            ? h.div
                .class("pool-limits")
                .attr("role", "group")
                .attr("aria-label", "Concurrency")
                .children(
                  ...([1, 2, 3, 4] as const).map((value) =>
                    h.button
                      .key(String(value))
                      .attr("type", "button")
                      .attr("aria-label", `${value} work slots`)
                      .attr("aria-pressed", state.concurrency === value ? "true" : "false")
                      .on("click", messages.limit(value))
                      .children(String(value)),
                  ),
                )
            : h.span
                .class("pool-limit-fixed")
                .children(
                  run.implementation === "unbounded" ? "no limit" : String(state.concurrency),
                ),
        ),
      ),
      ...(state.started ? [runStatusLine(h, summary, true)] : []),
      ...(result === null
        ? []
        : [
            h.div
              .class("pool-result")
              .attr("role", "group")
              .attr("aria-label", "Batch result")
              .children(
                resultGroup(h, "Saved", result.saved),
                resultGroup(h, "Failed", result.failed),
                resultGroup(h, "Remaining", result.remaining),
              ),
          ]),
      h.svg
        .class("pool-board")
        .attr("viewBox", "0 0 760 176")
        .attr("role", "group")
        .attr("aria-label", "Products not yet saved, in work slots, and saved")
        .children(
          h.svgText
            .attr("x", "20")
            .attr("y", "19")
            .class("pool-heading")
            .children(result ? "NOT SAVED" : "WAITING"),
          h.svgText
            .attr("x", "265")
            .attr("y", "19")
            .class("pool-heading")
            .children(
              run.implementation === "unbounded"
                ? "ALL START TOGETHER"
                : `${state.concurrency} WORK SLOT${state.concurrency === 1 ? "" : "S"}`,
            ),
          h.svgText.attr("x", "600").attr("y", "19").class("pool-heading").children("SAVED"),
          h.path.attr("d", "M165 76 H245 M535 76 H580").class("pool-flow"),
          ...Array.from({ length: state.concurrency }, (_, index) =>
            h.rect
              .key(`slot-${index}`)
              .class("pool-slot")
              .attr("x", String(253 + (index % 4) * 66))
              .attr("y", String(31 + Math.floor(index / 4) * 68))
              .attr("width", "60")
              .attr("height", "57")
              .attr("rx", "9"),
          ),
          ...state.products.map((product) => {
            const { x, y } = position(product, state.products);
            const focus = keyFor(product.phase);
            return h.g
              .key(String(product.id))
              .class(`pool-product is-${product.phase}`)
              .attr("data-product", String(product.id))
              .attr("data-phase", product.phase)
              .attr("tabindex", "0")
              .attr("role", "group")
              .attr("aria-label", `Product ${product.id}: ${label(product.phase)}`)
              .style({ transform: `translate(${x}px, ${y}px)` })
              .on("pointerenter", () => messages.point(focus))
              .on("pointerleave", messages.clear)
              .on("focus", messages.point(focus))
              .on("blur", messages.clear)
              .children(
                h.rect.attr("width", "28").attr("height", "30").attr("rx", "7"),
                h.svgText
                  .attr("x", "14")
                  .attr("y", "20")
                  .attr("text-anchor", "middle")
                  .children(String(product.id)),
                ...(inSlot(product.phase)
                  ? [
                      h.svgText
                        .class("pool-card-stage")
                        .attr("x", "14")
                        .attr("y", "44")
                        .attr("text-anchor", "middle")
                        .children(label(product.phase)),
                    ]
                  : []),
                ...(product.phase === "failed"
                  ? [
                      h.svgText
                        .class("pool-card-stage")
                        .attr("x", "14")
                        .attr("y", "44")
                        .attr("text-anchor", "middle")
                        .children("failed"),
                    ]
                  : []),
              );
          }),
        ),
      h.div.class("pool-history").children(
        h.p
          .class("pool-history-title")
          .children(
            h.span.class("pool-history-name").children("Timelines · ", formatDuration(state.now)),
            h.span.class("pool-key is-fetch").children("fetch"),
            h.span.class("pool-key is-save").children("save"),
            ...(state.cancelledAt === null
              ? []
              : [h.span.class("pool-key is-cancelled").children("cancellation requested")]),
            ...(state.settledAt === null
              ? []
              : [h.span.class("pool-key is-returned").children("import returned")]),
          ),
        h.div
          .class("pool-timelines")
          .attr("aria-label", "Product execution timelines")
          .children(
            ...state.products.map((product) => {
              const segments = state.segments.filter((segment) => segment.id === product.id);
              return h.div
                .key(String(product.id))
                .class("pool-timeline-row")
                .children(
                  h.span.children(`#${product.id}`),
                  h.div.class("pool-timeline-track").children(
                    ...segments.map((segment, index) => {
                      const description = `Product ${segment.id}: ${segment.stage}, ${formatDuration(segment.start)} to ${formatDuration(segment.end ?? state.now)}, ${segment.outcome}`;
                      return pointable(h.button, segment.stage)
                        .key(String(index))
                        .class(
                          `pool-segment is-${segment.stage} is-${segment.outcome}${pointed === segment.stage ? " is-active" : ""}`,
                        )
                        .attr("aria-label", description)
                        .attr("title", description)
                        .style({
                          left: percent(segment.start),
                          width: percent((segment.end ?? state.now) - segment.start),
                        })
                        .children(
                          segment.stage,
                          ...(segment.stopping === null
                            ? []
                            : [
                                h.span.class("pool-segment-tail").style({
                                  left: `${((segment.stopping - segment.start) / Math.max(1, (segment.end ?? state.now) - segment.start)) * 100}%`,
                                }),
                              ]),
                        );
                    }),
                    ...(state.cancelledAt === null
                      ? []
                      : [
                          h.span
                            .class("pool-cancelled")
                            .attr("aria-hidden", "true")
                            .style({ left: percent(state.cancelledAt) }),
                        ]),
                    ...(state.settledAt === null
                      ? []
                      : [
                          h.span
                            .class("pool-returned")
                            .attr("aria-hidden", "true")
                            .style({ left: percent(state.settledAt) }),
                        ]),
                    ...(segments.length === 0
                      ? [
                          pointable(h.button, "admit")
                            .class("pool-never")
                            .attr(
                              "aria-label",
                              `Product ${product.id}: ${state.outcome === null ? "waiting" : "never started"}`,
                            )
                            .children(state.outcome === null ? "waiting" : "never started"),
                        ]
                      : []),
                  ),
                );
            }),
            h.div
              .class("pool-axis")
              .children(
                h.span.children("0s"),
                h.span.children(formatDuration(scale / 2)),
                h.span.children(formatDuration(scale)),
              ),
          ),
      ),
      ...(run.cancelAt === undefined || state.cancelledAt !== null
        ? []
        : [
            h.p
              .class("pool-note")
              .children(`Cancels automatically after ${run.cancelAt / 1000} seconds.`),
          ]),
      ...(run.fail === undefined
        ? []
        : [h.p.class("pool-note").children(`Product ${run.fail.id} will fail.`)]),
    );
}
