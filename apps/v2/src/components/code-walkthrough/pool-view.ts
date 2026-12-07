import type { Html } from "effect/ui/html";
import type { PoolRun, PoolState } from "./pool-state";
import { runButton, runStatusLine } from "./run-view";
import type { RunControls } from "./run-view";
import { formatDuration } from "./run-state";

export interface PoolMessages<Msg> {
  readonly cancel: Msg;
  readonly pause: Msg;
  readonly point: (stage: string) => Msg;
  readonly clear: Msg;
  readonly limit: (value: 1 | 2 | 3 | 4) => Msg;
}

const active = (phase: string) => phase === "fetch" || phase === "save";
const inSlot = (phase: string) => active(phase) || phase === "stopping";
const plural = (count: number) => `${count} import${count === 1 ? "" : "s"}`;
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
  controls: RunControls<Msg>,
) {
  const saved = state.products.filter((product) => product.phase === "saved").length;
  const running = state.products.filter((product) => active(product.phase)).length;
  let summary = `${running} active / ${state.concurrency} slot${state.concurrency === 1 ? "" : "s"} · ${saved} / 8 saved`;
  if (!state.started) {
    summary = "Ready. Watch which products start.";
  }
  if (state.paused) {
    summary = `Paused at ${formatDuration(state.now)}. ${summary}`;
  }
  if (state.outcome === "completed") {
    summary = `All 8 saved in ${formatDuration(state.now)}.`;
  }
  if (state.outcome === "cancelled") {
    summary = `Cancelled. ${saved} saved; completed saves are not undone.`;
  }
  if (state.outcome === "failed") {
    const failed = state.products.find((product) => product.phase === "failed");
    summary = `Product ${failed?.id ?? "?"} failed; ${saved} saved.`;
  }
  const stoppingNow = state.products.filter((product) => product.phase === "stopping").length;
  if (state.outcome === null && stoppingNow > 0) {
    summary = `Stopping. Waiting for ${plural(stoppingNow)} to finish stopping…`;
  }
  const stopped = state.segments.filter((segment) => segment.stopping !== null);
  if (state.settledAt !== null && stopped.length > 0) {
    const late = stopped.filter(
      (segment) => segment.end === null || segment.end > (state.settledAt ?? 0),
    ).length;
    summary +=
      late === 0
        ? ` It returned at ${formatDuration(state.settledAt)}, after every import stopped.`
        : ` It returned at ${formatDuration(state.settledAt)}, while ${plural(late)} ${late === 1 ? "was" : "were"} still stopping.`;
  }
  const scale = Math.ceil(8 / state.concurrency) * 3000;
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
      runStatusLine(h, summary, controls.playing),
      h.div.class("pool-controls").children(
        runButton(h, state.started, controls),
        h.button
          .class("pool-pause")
          .attr("type", "button")
          .attr("aria-pressed", state.paused ? "true" : "false")
          .attr("aria-keyshortcuts", "Space")
          .attr("title", state.paused ? "Resume (space)" : "Pause (space)")
          .attr("disabled", !state.started || state.outcome !== null ? "" : undefined)
          .on("click", messages.pause)
          .children(state.paused ? "▶ Resume" : "❚❚ Pause"),
        ...(run.implementation !== "unbounded"
          ? [
              h.button
                .class("pool-cancel")
                .attr("type", "button")
                .attr(
                  "disabled",
                  !state.started || state.outcome !== null || state.cancelledAt !== null
                    ? ""
                    : undefined,
                )
                .on("click", messages.cancel)
                .children("Cancel import"),
            ]
          : []),
        h.div.class("pool-concurrency").children(
          h.span.children(
            run.implementation === "unbounded"
              ? "No admission limit"
              : `concurrency: ${state.concurrency}`,
          ),
          ...(run.implementation !== "unbounded" &&
          run.cancelAt === undefined &&
          run.fail === undefined &&
          run.limits !== false
            ? [
                h.div
                  .class("pool-limits")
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
                  ),
              ]
            : []),
        ),
      ),
      h.svg
        .class("pool-board")
        .attr("viewBox", "0 0 760 176")
        .attr("role", "group")
        .attr("aria-label", "Products waiting, in work slots, and saved")
        .children(
          h.svgText
            .attr("x", "20")
            .attr("y", "19")
            .class("pool-heading")
            .children(
              state.outcome === "cancelled" || state.outcome === "failed"
                ? "NOT STARTED / STOPPED"
                : "WAITING",
            ),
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
            "Product timelines · fetch / save / stopping",
            ...(state.settledAt === null
              ? []
              : [h.span.class("pool-returned-key").children(" · ┃ import returned")]),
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
                h.span.children(`${scale / 2000}s`),
                h.span.children(`${scale / 1000}s`),
              ),
          ),
      ),
      h.p
        .class("pool-note")
        .children(
          "Simulated I/O: fetch 2s, save 1s. An interrupted import takes 0.7s to stop.",
          ...(run.cancelAt === undefined ? [] : [` Auto-cancel at ${run.cancelAt / 1000}s.`]),
          ...(run.fail === undefined
            ? []
            : [` Product ${run.fail.id}'s fetch fails after ${run.fail.afterMs / 1000}s.`]),
        ),
    );
}
