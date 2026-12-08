import type { Html } from "effect/ui/html";
import type { Frame } from "./schema";
import type { StepSection } from "./navigation";
import { technologies, technologyMark } from "./heading-view";

export function stepIndexView<Msg>(
  h: Html.H<Msg>,
  frames: ReadonlyArray<Frame>,
  sections: ReadonlyArray<StepSection>,
  index: number,
  select: (index: number) => Msg,
  id: string,
) {
  return h.div
    .class("walkthrough-step-index")
    .attr("id", id)
    .attr("popover", "auto")
    .on("keydown", () => undefined)
    .attr("role", "group")
    .attr("aria-label", "All steps")
    .children(
      h.ol.class("walkthrough-step-index-sections").children(
        sections.map((section) => {
          const headingId = `${id}-section-${section.start}`;
          return h.li.key(String(section.start)).children(
            ...(section.label === undefined
              ? []
              : [
                  h.p
                    .class("walkthrough-step-index-heading")
                    .attr("id", headingId)
                    .children(section.label),
                ]),
            h.ol
              .class("walkthrough-step-index-steps")
              .attr("aria-labelledby", section.label === undefined ? undefined : headingId)
              .children(
                frames.slice(section.start, section.end).map((frame, offset) => {
                  const position = section.start + offset;
                  return h.li.key(String(position)).children(
                    h.button
                      .attr("type", "button")
                      .attr(
                        "aria-label",
                        `Go to step ${position + 1}: ${frame.title}${frame.technology === undefined ? "" : ` (${technologies[frame.technology].label})`}`,
                      )
                      .attr("aria-current", position === index ? "step" : undefined)
                      .attr("autofocus", position === index ? "" : undefined)
                      .attr("popovertarget", id)
                      .attr("popovertargetaction", "hide")
                      .on("click", select(position))
                      .children(
                        h.span
                          .class("walkthrough-step-index-number")
                          .attr("aria-hidden", "true")
                          .children(String(position + 1)),
                        technologyMark(h, frame.technology),
                        h.span.class("walkthrough-step-index-title").children(frame.title),
                      ),
                  );
                }),
              ),
          );
        }),
      ),
    );
}
