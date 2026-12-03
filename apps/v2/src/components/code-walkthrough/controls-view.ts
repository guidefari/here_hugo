import type { Html } from "effect/ui/html";
import type { Frame } from "./schema";

export interface ControlMessages<Msg> {
  readonly previous: Msg;
  readonly next: Msg;
  readonly last: Msg;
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
          .attr("disabled", index === 0 ? "" : undefined)
          .on("click", messages.previous)
          .children("← Previous"),
        h.ol.class("walkthrough-dots").children(
          frames.map((entry, position) =>
            h.li.key(entry.title).children(
              h.button
                .class(position < index ? "is-seen" : "")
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
          .attr("disabled", index === finalIndex ? "" : undefined)
          .on("click", messages.next)
          .children("Next →"),
      ),
    h.div.class("walkthrough-hints").children(
      h.span.class("walkthrough-keys").children("← → step · Esc exits focus"),
      h.button
        .attr("type", "button")
        .attr("disabled", index === finalIndex ? "" : undefined)
        .on("click", messages.last)
        .children("Show complete example"),
    ),
  );
}
