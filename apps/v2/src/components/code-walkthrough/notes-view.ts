import type { Html } from "effect/ui/html";
import type { Frame } from "./schema";

const pad = (value: number) => `${value}`.padStart(2, "0");

export function notesView<Msg>(h: Html.H<Msg>, frame: Frame, index: number, total: number) {
  return h.div
    .key(frame.title)
    .class("walkthrough-step")
    .attr("aria-live", "polite")
    .attr("aria-atomic", "true")
    .children(
      h.p
        .class("walkthrough-step-count")
        .children(
          h.span.class("walkthrough-sr").children(`Step ${index + 1} of ${total}`),
          h.span.attr("aria-hidden", "true").children(`${pad(index + 1)} / ${pad(total)}`),
        ),
      h.h2.children(frame.title),
      h.p.class("walkthrough-explanation").children(frame.explanation),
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
