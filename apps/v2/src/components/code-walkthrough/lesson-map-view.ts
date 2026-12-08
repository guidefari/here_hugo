import type { Html } from "effect/ui/html";
import type { Frame } from "./schema";
import { stepSections } from "./navigation";
import { technologyMark } from "./heading-view";

export function lessonMapView<Msg>(
  h: Html.H<Msg>,
  frames: ReadonlyArray<Frame>,
  index: number,
  select: (index: number) => Msg,
) {
  return h.nav
    .class("walkthrough-map")
    .attr("aria-label", "Lesson map")
    .children(
      h.ol.class("walkthrough-map-sections").children(
        stepSections(frames).map((section, sectionIndex) => {
          const current = index >= section.start && index < section.end;
          return h.li
            .key(String(section.start))
            .class(["walkthrough-map-section", current && "is-current"].filter(Boolean).join(" "))
            .children(
              h.p.class("walkthrough-map-heading").children(
                h.span
                  .class("walkthrough-map-number")
                  .attr("aria-hidden", "true")
                  .children(String(sectionIndex + 1).padStart(2, "0")),
                h.span.children(section.label ?? "Steps"),
              ),
              h.ol.class("walkthrough-map-steps").children(
                frames.slice(section.start, section.end).map((frame, offset) => {
                  const position = section.start + offset;
                  return h.li.key(String(position)).children(
                    h.button
                      .class(
                        [
                          "walkthrough-map-step",
                          position < index && "is-seen",
                          position === index && "is-current",
                        ]
                          .filter(Boolean)
                          .join(" "),
                      )
                      .attr("type", "button")
                      .attr("aria-current", position === index ? "step" : undefined)
                      .on("click", select(position))
                      .children(
                        h.span
                          .class("walkthrough-map-step-number")
                          .attr("aria-hidden", "true")
                          .children(String(position + 1)),
                        technologyMark(h, frame.technology),
                        h.span.children(frame.title),
                      ),
                  );
                }),
              ),
            );
        }),
      ),
    );
}
