import type { Html } from "effect/ui/html";
import type { Frame } from "./schema";

export function notesView<Msg>(h: Html.H<Msg>, frame: Frame, index: number, total: number) {
  const prose = frame.prose;
  return h.div
    .key(frame.group ?? frame.title)
    .class("walkthrough-step")
    .attr("aria-live", "polite")
    .attr("aria-atomic", "true")
    .children(
      h.span.class("walkthrough-sr").children(`Step ${index + 1} of ${total}`),
      h.h2.children(frame.title),
      ...(prose
        ? [
            h.div.class("walkthrough-prose").children(
              ...prose.map((paragraph, position) =>
                h.p
                  .key(paragraph.id)
                  .class(
                    position === prose.length - 1
                      ? "walkthrough-explanation walkthrough-prose-paragraph is-current"
                      : "walkthrough-explanation walkthrough-prose-paragraph",
                  )
                  .attr("data-prose-id", paragraph.id)
                  .children(paragraph.text),
              ),
            ),
          ]
        : [h.p.class("walkthrough-explanation").children(frame.explanation)]),
      ...(frame.points?.length
        ? [
            h.ul
              .class("walkthrough-points")
              .children(...frame.points.map((point) => h.li.children(point))),
          ]
        : []),
      ...(frame.implication
        ? [h.p.class("walkthrough-implication").children(frame.implication)]
        : []),
      ...(frame.docs.length
        ? [
            h.nav
              .class("walkthrough-docs")
              .attr("aria-label", "Further reading")
              .children(...frame.docs.map((doc) => h.a.attr("href", doc.href).children(doc.label))),
          ]
        : []),
    );
}
