import type { Html } from "effect/ui/html";
import type { Frame } from "./schema";
import { normalizeHoverKey } from "./code-view";
import type { HoverMessages } from "./code-view";
import { proseView, tokenizeProse } from "./prose-view";
import { resourcesView } from "./resources-view";
import { headingView } from "./heading-view";

export function notesView<Msg>(
  h: Html.H<Msg>,
  frame: Frame,
  index: number,
  total: number,
  hover: HoverMessages<Msg>,
  outcome: "pending" | "confirmed" | "unexpected" | null = null,
  previous?: Frame,
) {
  const prose = frame.prose;
  const seen = new Set(
    previous?.group !== undefined && previous.group === frame.group
      ? (previous.prose ?? []).map(({ id, text }) => `${id}\n${text}`)
      : [],
  );
  const fresh = (prose ?? []).filter(({ id, text }) => !seen.has(`${id}\n${text}`));
  const currentIds = new Set(
    (fresh.length > 0 ? fresh : (prose ?? []).slice(-1)).map(({ id }) => id),
  );
  const references = [...(frame.references ?? []), ...(frame.links ?? [])];
  const proseKey = hover.active?.startsWith("prose:") ? normalizeHoverKey(hover.active) : undefined;
  return h.div
    .key(frame.group ?? frame.title)
    .class("walkthrough-step")
    .attr("aria-live", "polite")
    .attr("aria-atomic", "true")
    .children(
      h.span.class("walkthrough-sr").children(`Step ${index + 1} of ${total}`),
      headingView(h, frame),
      ...(prose
        ? [
            h.div.class("walkthrough-prose").children(
              ...prose.map((paragraph) =>
                h.p
                  .key(paragraph.id)
                  .class(
                    [
                      "walkthrough-explanation walkthrough-prose-paragraph",
                      currentIds.has(paragraph.id) && "is-current",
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
      ...(frame.figure
        ? [
            h.figure
              .class("walkthrough-figure")
              .children(
                h.img
                  .attr("src", frame.figure.src)
                  .attr("alt", frame.figure.alt)
                  .attr("width", String(frame.figure.width))
                  .attr("height", String(frame.figure.height))
                  .attr("loading", "lazy"),
                ...(frame.figure.caption ? [h.figcaption.children(frame.figure.caption)] : []),
              ),
          ]
        : []),
      ...(frame.points?.length
        ? [
            h.ul
              .class("walkthrough-points")
              .children(...frame.points.map((point) => h.li.children(point))),
          ]
        : []),
      ...(outcome === "unexpected"
        ? [
            h.p
              .class("walkthrough-implication walkthrough-outcome is-unexpected")
              .children(
                "This run didn't behave as described here, so the conclusion is hidden. Use Run again, or check the trace.",
              ),
          ]
        : []),
      ...(frame.implication && (outcome === null || outcome === "confirmed")
        ? [
            h.p
              .class(
                outcome === "confirmed"
                  ? "walkthrough-implication walkthrough-outcome"
                  : "walkthrough-implication",
              )
              .children(...proseView(h, frame.implication, references, hover, "implication")),
          ]
        : []),
      ...resourcesView(h, frame.docs),
    );
}
