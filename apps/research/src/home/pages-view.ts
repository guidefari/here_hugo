import type { Message } from "../app";
import type { HtmlBuilder } from "../ui-types";
import { pageGroups } from "./pages";
import "./pages.css";

export function pagesView(h: HtmlBuilder<Message>) {
  return h.nav
    .class("page-directory")
    .attr("id", "pages")
    .attr("aria-labelledby", "pages-heading")
    .children(
      h.header
        .class("floor-plan-heading")
        .children(
          h.h2.attr("id", "pages-heading").children("Experiments and studies"),
          h.p.children("Every page inside the rooms, plus the standalone studies."),
        ),
      pageGroups.map((group) =>
        h.section
          .key(group.id)
          .class("page-directory-group")
          .children(
            h.h3.children(
              group.title,
              h.span.class("page-directory-count").children(` (${group.pages.length})`),
            ),
            h.ul.class("page-directory-links").children(
              group.pages.map((page) =>
                h.li.key(page.href).children(
                  h.a
                    .attr("href", page.href)
                    .attr("target", group.reload ? "_top" : undefined)
                    .children(page.title),
                ),
              ),
            ),
          ),
      ),
    );
}
