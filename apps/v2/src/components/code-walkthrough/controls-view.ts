import type { Html } from "effect/ui/html";
import type { Frame } from "./schema";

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
) {
  const finalIndex = frames.length - 1;
  return h.div.class("walkthrough-controls").children(
    h.nav
      .class("walkthrough-stepper")
      .attr("aria-label", "Walkthrough steps")
      .children(
        h.button
          .class("walkthrough-step-button")
          .attr("type", "button")
          .attr("aria-label", "Previous step")
          .attr("disabled", index === 0 ? "" : undefined)
          .on("click", messages.previous)
          .children(h.span.attr("aria-hidden", "true").children("←")),
        h.ol.class("walkthrough-dots").children(
          frames.map((entry, position) =>
            h.li.key(entry.title).children(
              h.button
                .attr("type", "button")
                .attr("aria-label", `Step ${position + 1}: ${entry.title}`)
                .attr("aria-current", position === index ? "step" : "false")
                .on("click", messages.select(position))
                .children(`${position + 1}`),
            ),
          ),
        ),
        h.button
          .class("walkthrough-step-button")
          .attr("type", "button")
          .attr("aria-label", "Next step")
          .attr("disabled", index === finalIndex ? "" : undefined)
          .on("click", messages.next)
          .children(h.span.attr("aria-hidden", "true").children("→")),
      ),
  );
}
