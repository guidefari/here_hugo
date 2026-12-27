import { Html } from "effect/ui/html";
import type { HtmlBuilder } from "../ui-types";
import { cylinderPhase, cylinders, firingOrder, strokeAt, strokes, variantList } from "./engine";
import type { Cylinder } from "./engine";
import { speeds, StudyMessage } from "./study-model";
import type { StudyModel } from "./study-model";

type Builder = HtmlBuilder<StudyMessage>;

export function controlsView(model: StudyModel, h: Builder, inspectionActive = false) {
  return h.div.class("m54-controls").children(
    cycleView(model, h),
    h.div.class("m54-control-row").children(
      h.div
        .class("m54-group")
        .attr("role", "group")
        .attr("aria-label", "Turn the engine")
        .children(
          h.button
            .attr("type", "button")
            .class("m54-button is-primary")
            .attr("disabled", inspectionActive ? "" : undefined)
            .on("click", () => StudyMessage.ClickedPlay())
            .children(model.playing ? "Pause" : "Play"),
          speeds.map(({ rpm, label }) =>
            h.button
              .key(label)
              .attr("type", "button")
              .class("m54-button")
              .attr("aria-pressed", model.rpm === rpm ? "true" : "false")
              .attr("disabled", inspectionActive ? "" : undefined)
              .on("click", () => StudyMessage.ClickedSpeed({ rpm }))
              .children(label),
          ),
        ),
      h.div.class("m54-group m54-explode").children(
        h.label.attr("for", "m54-explode").children("Explode"),
        h.input
          .attr("id", "m54-explode")
          .attr("type", "range")
          .attr("min", "0")
          .attr("max", "100")
          .attr("step", "1")
          .attr("disabled", inspectionActive ? "" : undefined)
          .value(String(Math.round(model.explode * 100)))
          .on("input", ({ value }) =>
            StudyMessage.ChangedExplode({ explode: Number(value) / 100 }),
          ),
      ),
      h.button
        .attr("type", "button")
        .class("m54-button")
        .attr("aria-pressed", model.cutaway ? "true" : "false")
        .attr("disabled", inspectionActive ? "" : undefined)
        .on("click", () => StudyMessage.ClickedCutaway())
        .children("Cutaway"),
      h.div
        .class("m54-group")
        .attr("role", "group")
        .attr("aria-label", "Engine size")
        .children(
          variantList.map(({ id, litres }) =>
            h.button
              .key(id)
              .attr("type", "button")
              .class("m54-button")
              .attr("aria-pressed", model.variant === id ? "true" : "false")
              .attr("aria-label", `${litres} litre, M54${id}`)
              .on("click", () => StudyMessage.ClickedVariant({ variant: id }))
              .children(litres),
          ),
        ),
    ),
  );
}

const percent = (degrees: number) => `${(degrees / 720) * 100}%`;

function strokeBlocks(cylinder: Cylinder) {
  return Array.from({ length: 5 }, (_, index) => {
    const phase = cylinderPhase(cylinder, 0);
    const from = Math.floor(phase / 180) * 180 + index * 180 - phase;
    const start = Math.max(0, from);
    const end = Math.min(720, from + 180);
    return { start, width: end - start, stroke: strokeAt(cylinder, start) };
  }).filter(({ width }) => width > 0);
}

const rows = firingOrder.map((cylinder) => ({ cylinder, blocks: strokeBlocks(cylinder) }));

function cycleView(model: StudyModel, h: Builder) {
  const firing = cylinders.find((cylinder) => cylinderPhase(cylinder, model.crank) < 120);
  return h.div.class("m54-cycle").children(
    h.div.class("m54-cycle-head").children(
      h.p.children(
        "Crank ",
        h.output.attr("for", "m54-crank").children(`${model.crank}°`),
        firing ? h.span.children(`Cylinder ${firing} is pushing`) : null,
      ),
      h.ul
        .class("m54-legend")
        .attr("aria-label", "Stroke colours")
        .children(
          strokes.map((stroke) =>
            h.li.key(stroke).class(`is-${stroke.toLowerCase()}`).children(stroke),
          ),
        ),
    ),
    h.div.class("m54-tracks").children(
      h.div
        .class("m54-rows")
        .attr("aria-hidden", "true")
        .children(
          rows.map(({ cylinder, blocks }) =>
            h.div
              .key(String(cylinder))
              .class("m54-track")
              .children(
                h.span.class("m54-track-name").children(String(cylinder)),
                h.div.class("m54-track-line").children(
                  blocks.map(({ start, width, stroke }) =>
                    h.i
                      .key(String(start))
                      .class(`is-${stroke.toLowerCase()}`)
                      .style({ insetInlineStart: percent(start), inlineSize: percent(width) }),
                  ),
                ),
              ),
          ),
          h.div
            .class("m54-playhead-area")
            .children(
              h.div.class("m54-playhead").style({ insetInlineStart: percent(model.crank) }),
            ),
        ),
      h.input
        .attr("id", "m54-crank")
        .ref(Html.ref("m54-crank", "input"))
        .attr("type", "range")
        .attr("min", "0")
        .attr("max", "719")
        .attr("step", "1")
        .attr("aria-label", "Crank angle over two turns")
        .attr(
          "aria-valuetext",
          `${model.crank} degrees, cylinder 1 on ${strokeAt(1, model.crank).toLowerCase()}`,
        )
        .value(String(model.crank))
        .on("input", ({ value }) => StudyMessage.ChangedCrank({ crank: Number(value) })),
    ),
  );
}
