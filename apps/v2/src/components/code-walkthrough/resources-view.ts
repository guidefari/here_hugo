import type { Html } from "effect/ui/html";
import type { Frame } from "./schema";

export function resourcesView<Msg>(h: Html.H<Msg>, docs: Frame["docs"]) {
  if (docs.length === 0) {
    return [];
  }

  const enriched = docs.some((doc) => doc.icon !== undefined || doc.description !== undefined);
  const nav = h.nav.attr("aria-label", "Further reading");
  if (!enriched) {
    return [
      nav
        .class("walkthrough-docs")
        .children(...docs.map((doc) => h.a.attr("href", doc.href).children(doc.label))),
    ];
  }

  return [
    nav.class("walkthrough-docs walkthrough-resources").children(
      h.ul.class("walkthrough-resource-list").children(
        ...docs.map((doc) =>
          h.li.children(
            h.a
              .class("walkthrough-resource")
              .attr("href", doc.href)
              .attr("aria-label", doc.label)
              .children(
                ...(doc.icon
                  ? [
                      h.img
                        .class("walkthrough-resource-icon")
                        .attr("src", doc.icon)
                        .attr("alt", "")
                        .attr("width", "24")
                        .attr("height", "24"),
                    ]
                  : []),
                h.span
                  .class("walkthrough-resource-copy")
                  .children(
                    h.span.class("walkthrough-resource-label").children(doc.label),
                    ...(doc.description
                      ? [h.span.class("walkthrough-resource-description").children(doc.description)]
                      : []),
                  ),
                h.span
                  .class("walkthrough-resource-arrow")
                  .attr("aria-hidden", "true")
                  .children("↗"),
              ),
          ),
        ),
      ),
    ),
  ];
}
