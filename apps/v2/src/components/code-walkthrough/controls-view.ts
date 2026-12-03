import type { Html } from "effect/ui/html";
import type { Frame } from "./schema";
import { navigationGroups, sectionIndex } from "./navigation";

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
  const groups = navigationGroups(frames);
  const current = groups.find((group) => index >= group.start && index < group.end);
  return h.div.class("walkthrough-controls").children(
    h.nav
      .class("walkthrough-stepper")
      .attr("aria-label", "Walkthrough steps")
      .children(
        h.select
          .class("walkthrough-section")
          .attr("aria-label", "Walkthrough section")
          .value(String(current?.start ?? 0))
          .on("change", ({ value }) => {
            const selected = sectionIndex(value, groups);
            if (selected === undefined) {
              return undefined;
            }
            return messages.select(selected);
          })
          .children(
            groups.map((group) =>
              h.option
                .key(String(group.start))
                .attr("value", String(group.start))
                .children(group.label),
            ),
          ),
        h.button
          .class("walkthrough-step-button")
          .attr("type", "button")
          .attr("aria-label", "Previous step")
          .attr("disabled", index === 0 ? "" : undefined)
          .on("click", messages.previous)
          .children(h.span.attr("aria-hidden", "true").children("←")),
        h.ol.class("walkthrough-dots").children(
          frames.slice(current?.start ?? 0, current?.end ?? 0).map((entry, offset) => {
            const position = (current?.start ?? 0) + offset;
            return h.li.key(String(position)).children(
              h.button
                .attr("type", "button")
                .attr("aria-label", `Step ${position + 1}: ${entry.title}`)
                .attr("aria-current", position === index ? "step" : "false")
                .on("click", messages.select(position))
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
  );
}
