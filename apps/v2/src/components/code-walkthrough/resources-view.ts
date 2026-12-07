import type { Html } from "effect/ui/html";
import { externalLinkAttrs } from "./external-link";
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
        .children(...docs.map((doc) => link(h, doc.href).children(doc.label))),
    ];
  }

  return [
    nav.class("walkthrough-docs walkthrough-resources").children(
      h.ul.class("walkthrough-resource-list").children(
        ...docs.map((doc) =>
          h.li.children(
            link(h, doc.href)
              .class("walkthrough-resource")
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

function link<Msg>(h: Html.H<Msg>, href: string) {
  const { target, rel } = externalLinkAttrs(href);
  return h.a.attr("href", href).attr("target", target).attr("rel", rel);
}
