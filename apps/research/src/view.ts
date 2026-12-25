import { Array } from "effect";
import { Html } from "effect/ui/html";
import type { Document, HtmlBuilder } from "./ui-types";
import type { Message, Model } from "./app";
import type { Report } from "./report";
import { formatDate } from "./report";
import type { HeaderVariant } from "./reader-view";
import { readerView } from "./reader-view";
import { moodboardView } from "./moodboard/view";
import { wheelAtlasView } from "./wheels/view";
import { foundationsTitle, foundationsView } from "./foundations/view";
import { isFoundationsPath } from "./foundations/map";
import { indexDialogView, siteBarView, siteFooterView } from "./compass/view";
import { homeView } from "./home/view";
import { e46View } from "./e46/view";
import { isEnginePath } from "./m54/parts";
import { engineView } from "./m54/view";

export function view(model: Model, h: HtmlBuilder<Message>): Document {
  const room = roomView(model, h);
  return {
    title: room.title,
    body: h.div
      .class("compass-host")
      .ref(Html.ref("page-top", "div"))
      .children(room.body, indexDialogView(model, h)),
  };
}

function roomView(model: Model, h: HtmlBuilder<Message>): Document {
  if (model.path.replace(/\/$/, "") === "/e46") {
    return e46View(h);
  }
  if (isEnginePath(model.path)) {
    return engineView(model, h);
  }
  if (model.path === "/wheels" || model.path.startsWith("/wheels/")) {
    return wheelAtlasView(model, h);
  }
  if (model.path.replace(/\/$/, "") === "/moodboard") {
    return {
      title: "Judging books by their covers (jk jk)",
      body: h.main
        .attr("id", "main-content")
        .ref(Html.ref("main-content", "main"))
        .attr("tabindex", "-1")
        .class("immersive-host")
        .children(moodboardView(model.anchor, h)),
    };
  }
  const report = model.reports.find(
    (entry) => `/reports/${entry.id}/` === `${model.path.replace(/\/$/, "")}/`,
  );
  const foundations = isFoundationsPath(model.path);
  return {
    title: foundations
      ? foundationsTitle(model.path)
      : `${report?.title ?? "Research library"} | Guide Fari Research`,
    body: h.div.children(
      siteBarView(model, h),
      h.main
        .attr("id", "main-content")
        .ref(Html.ref("main-content", "main"))
        .attr("tabindex", "-1")
        .class(pageClass(foundations, report))
        .children(foundations ? foundationsView(model, h) : pageView(model, report, h)),
      siteFooterView(h),
    ),
  };
}

function pageClass(foundations: boolean, report: Report | undefined): string {
  if (foundations) {
    return "foundations-page";
  }
  if (report) {
    return "report-page";
  }
  return "library-page";
}

function pageView(model: Model, report: Report | undefined, h: HtmlBuilder<Message>) {
  if (model.path === "/") {
    return homeView(model, h);
  }
  if (report) {
    return reportView(model, report, h);
  }
  return h.section
    .class("intro")
    .children(
      h.h1.children("Not on this shelf."),
      h.a.attr("href", "/").children("Back to the research library"),
    );
}
function reportView(model: Model, report: Report, h: HtmlBuilder<Message>) {
  const parent = model.reports.find((entry) => entry.id === report.parent);
  const supporting = model.reports
    .filter((entry) => entry.parent === report.id)
    .sort((a, b) => a.title.localeCompare(b.title));
  const header = (variant: HeaderVariant) =>
    h.header
      .class(`report-header is-${variant.toLowerCase()}`)
      .children(
        h.a.attr("href", "/").children("← Research library"),
        parent
          ? h.p.children(
              h.a.attr("href", `/reports/${parent.id}/`).children(`Part of: ${parent.title}`),
            )
          : null,
        h.p
          .class("eyebrow")
          .children(
            `Agent-generated research · ${formatDate(report.date)}`,
            report.updated ? ` · updated ${formatDate(report.updated)}` : "",
          ),
        h.h1.children(report.title),
        h.p.class("lede").children(report.description),
        tagsView(report, h),
        h.p
          .class("notice")
          .children(
            "Generated with AI assistance. Claims may be incomplete or out of date. Check the linked sources before relying on them.",
          ),
      );
  return h.article.children(
    readerView(model, report, header, h),
    Array.match(supporting, {
      onEmpty: () => null,
      onNonEmpty: (notes) =>
        h.details
          .class("supporting-notes")
          .children(
            h.summary.children(`Supporting research (${notes.length} notes)`),
            h.ul.children(
              notes.map((note) =>
                h.li
                  .key(note.id)
                  .children(h.a.attr("href", `/reports/${note.id}/`).children(note.title)),
              ),
            ),
          ),
    }),
  );
}

function tagsView(report: Report, h: HtmlBuilder<Message>) {
  return Array.match(report.tags, {
    onEmpty: () => null,
    onNonEmpty: (tags) =>
      h.ul
        .class("tags")
        .attr("aria-label", "Topics")
        .children(tags.map((tag) => h.li.key(tag).children(tag))),
  });
}
