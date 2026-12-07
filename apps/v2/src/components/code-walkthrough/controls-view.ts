import type { Html } from "effect/ui/html";
import type { Frame } from "./schema";
import { stepIndexView } from "./step-index-view";
import { sectionAt, stepSections } from "./navigation";

export interface ControlMessages<Msg> {
  readonly previous: Msg;
  readonly next: Msg;
  readonly select: (index: number) => Msg;
}

export function controlsView<Msg>(
  h: Html.H<Msg>,
  frames: ReadonlyArray<Frame>,
  index: number,
  messages: ControlMessages<Msg>,
  indexId: string,
) {
  const finalIndex = frames.length - 1;
  const sections = stepSections(frames);
  const current = sectionAt(sections, index);
  const position = `Step ${index + 1} of ${frames.length}`;
  const summary = current?.label === undefined ? position : `${position}, ${current.label}`;
  return h.div.class("walkthrough-controls").children(
    h.nav
      .class("walkthrough-stepper")
      .attr("aria-label", "Walkthrough steps")
      .children(
        h.div
          .class("walkthrough-section")
          .on("keydown", () => undefined)
          .children(
            h.button
              .class("walkthrough-section-toggle")
              .attr("type", "button")
              .attr("aria-label", `${summary}: show all steps`)
              .attr("popovertarget", indexId)
              .children(
                h.span.class("walkthrough-step-position").children(position),
                ...(current?.label === undefined
                  ? []
                  : [h.span.class("walkthrough-section-label").children(current.label)]),
                h.span.class("walkthrough-section-chevron").attr("aria-hidden", "true").children(),
              ),
            stepIndexView(h, frames, sections, index, messages.select, indexId),
          ),
        h.div.class("walkthrough-local-navigation").children(
          h.button
            .class("walkthrough-step-button")
            .attr("type", "button")
            .attr("aria-label", "Previous step")
            .attr("disabled", index === 0 ? "" : undefined)
            .on("click", messages.previous)
            .children(h.span.attr("aria-hidden", "true").children("←")),
          h.ol.class("walkthrough-dots").children(
            frames.slice(current?.start ?? 0, current?.end ?? 0).map((entry, offset) => {
              const step = (current?.start ?? 0) + offset;
              return h.li.key(String(step)).children(
                h.button
                  .attr("type", "button")
                  .attr("aria-label", `Step ${step + 1}: ${entry.title}`)
                  .attr("aria-current", step === index ? "step" : "false")
                  .on("click", messages.select(step))
                  .children(h.span.attr("aria-hidden", "true").children()),
              );
            }),
          ),
          h.button
            .class("walkthrough-step-button")
            .attr("type", "button")
            .attr("aria-label", "Next step")
            .attr("disabled", index === finalIndex ? "" : undefined)
            .on("click", messages.next)
            .children(h.span.attr("aria-hidden", "true").children("→")),
        ),
      ),
  );
}
