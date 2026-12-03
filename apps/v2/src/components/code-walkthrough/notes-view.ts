import type { Html } from "effect/ui/html";
import type { Frame } from "./schema";
import { normalizeHoverKey } from "./code-view";
import type { HoverMessages } from "./code-view";
import { proseView, tokenizeProse } from "./prose-view";

export function notesView<Msg>(
  h: Html.H<Msg>,
  frame: Frame,
  index: number,
  total: number,
  hover: HoverMessages<Msg>,
) {
  const prose = frame.prose;
  const references = [...(frame.references ?? []), ...(frame.links ?? [])];
  const proseKey = hover.active?.startsWith("prose:") ? normalizeHoverKey(hover.active) : undefined;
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
                    [
                      "walkthrough-explanation walkthrough-prose-paragraph",
                      position === prose.length - 1 && "is-current",
                      proseKey !== undefined &&
                        !tokenizeProse(paragraph.text, references).some(
                          (part) => part.key === proseKey,
                        ) &&
                        "is-dimmed",
                    ]
                      .filter(Boolean)
                      .join(" "),
                  )
                  .attr("data-prose-id", paragraph.id)
                  .children(
                    ...proseView(h, paragraph.text, references, hover, `paragraph:${paragraph.id}`),
                  ),
              ),
            ),
          ]
        : [
            h.p
              .class("walkthrough-explanation")
              .children(...proseView(h, frame.explanation, references, hover, "explanation")),
          ]),
      ...(frame.points?.length
        ? [
            h.ul
              .class("walkthrough-points")
              .children(...frame.points.map((point) => h.li.children(point))),
          ]
        : []),
      ...(frame.implication
        ? [
            h.p
              .class("walkthrough-implication")
              .children(...proseView(h, frame.implication, references, hover, "implication")),
          ]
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
