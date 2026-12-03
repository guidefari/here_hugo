import type { Html } from "effect/ui/html";
import type { Frame } from "./schema";
import { navigationGroups } from "./navigation";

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
  sectionsId: string,
) {
  const finalIndex = frames.length - 1;
  const groups = navigationGroups(frames);
  const current = groups.find((group) => index >= group.start && index < group.end);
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
              .attr("aria-label", `Current section: ${current?.label ?? "Sections"}`)
              .attr("popovertarget", sectionsId)
              .children(
                h.span.class("walkthrough-section-label").children(current?.label ?? "Sections"),
                h.span
                  .class("walkthrough-section-chevron")
                  .attr("aria-hidden", "true")
                  .children("⌄"),
              ),
            h.div
              .class("walkthrough-section-menu")
              .attr("id", sectionsId)
              .attr("popover", "auto")
              .attr("role", "group")
              .attr("aria-label", "Walkthrough sections")
              .children(
                groups.map((group) =>
                  h.button
                    .key(String(group.start))
                    .attr("type", "button")
                    .attr("aria-label", `Go to section: ${group.label}`)
                    .attr("aria-current", group === current ? "true" : undefined)
                    .attr("autofocus", group === current ? "" : undefined)
                    .attr("popovertarget", sectionsId)
                    .attr("popovertargetaction", "hide")
                    .on("click", messages.select(group.start))
                    .children(group.label),
                ),
              ),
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
      ),
  );
}
