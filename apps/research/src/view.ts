import { Array } from "effect";
import { Html } from "@effect/ui/html";
import type { Document, HtmlBuilder } from "./ui-types";
import { ChangedQuery, Message, Model } from "./app";
import { Report, formatDate } from "./report";
import { HeaderVariant, readerView } from "./reader-view";
import { moodboardView } from "./moodboard/view";
import { wheelAtlasView } from "./wheels/view";
import { foundationsTitle, foundationsView } from "./foundations/view";
import { foundationsHref, isFoundationsPath } from "./foundations/map";

export function view(model: Model, h: HtmlBuilder<Message>): Document {
  if (model.path === "/wheels" || model.path.startsWith("/wheels/")) {
    return wheelAtlasView(model, h);
  }
  if (model.path.replace(/\/$/, "") === "/moodboard") {
    return {
      title: "Judging books by their covers (jk jk)",
      body: h.main.attr("id", "main-content").ref(Html.ref("main-content", "main"))
        .attr("tabindex", "-1").class("immersive-host").children(moodboardView(model.anchor, h)),
    };
  }
  const report = model.reports.find((entry) => `/reports/${entry.id}/` === `${model.path.replace(/\/$/, "")}/`);
  const foundations = isFoundationsPath(model.path);
  return {
    title: foundations ? foundationsTitle(model.path) : `${report?.title ?? "Research library"} | Guide Fari Research`,
    body: h.div.children(
      h.header.class("site-header").children(
        h.a.class("skip-link").attr("href", "#main-content").children("Skip to content"),
        h.a.class("brand").attr("href", "/").children("Guide Fari ", h.span.children("Research")),
        h.nav.attr("aria-label", "Primary").children(
          h.a.attr("href", "/").children("Library"),
          h.a.attr("href", foundationsHref).attr("aria-current", foundations ? "page" : "false").children("Foundations"),
          h.a.attr("href", "/moodboard/").children("Moodboard"),
          h.a.attr("href", "/wheels/").children("Wheels"),
          h.a.attr("href", "/gpu/").attr("target", "_top").children("GPU lab"),
          h.a.attr("href", "/rss.xml").attr("target", "_top").children("RSS"),
          h.a.attr("href", "https://guidefari.com").children("Main blog ↗"),
        ),
      ),
      h.main.attr("id", "main-content").ref(Html.ref("main-content", "main"))
        .attr("tabindex", "-1").class(pageClass(foundations, report))
        .children(foundations ? foundationsView(model, h) : pageView(model, report, h)),
      h.footer.class("site-footer").children(
        h.p.children("Agent-generated research, collected by ", h.a.attr("href", "https://guidefari.com").children("Guide Fari"), "."),
        h.p.children("Research notes, not finished articles. Follow the sources and check the dates."),
      ),
    ),
  };
}

function pageClass(foundations: boolean, report: Report | undefined): string {
  if (foundations) return "foundations-page";
  if (report) return "report-page";
  return "library-page";
}

function pageView(model: Model, report: Report | undefined, h: HtmlBuilder<Message>) {
  if (model.path === "/") return libraryView(model, h);
  if (report) return reportView(model, report, h);
  return h.section.class("intro").children(
    h.h1.children("Not on this shelf."),
    h.a.attr("href", "/").children("Back to the research library"),
  );
}

function libraryView(model: Model, h: HtmlBuilder<Message>) {
  const reports = model.reports.filter((report) => !report.parent);
  const visible = reports.filter((report) =>
    `${report.title} ${report.description} ${report.tags.join(" ")}`.toLowerCase().includes(model.query.trim().toLowerCase()));
  return h.div.children(
    h.section.class("intro").children(
      h.p.class("eyebrow").children("The research shelf"),
      h.h1.children("A place to read the research."),
      h.p.class("lede").children("Evidence, source notes, and open questions from my agents. Kept separate from the articles I write myself."),
    ),
    h.section.class("moodboard-entry").attr("aria-labelledby", "moodboard-heading").children(
      h.div.children(
        h.p.class("eyebrow").children("Visual research"),
        h.h2.attr("id", "moodboard-heading").children(
          h.a.attr("href", "/moodboard/").children("Judging books by their covers (jk jk)"),
        ),
        h.p.children("An interactive cover moodboard."),
      ),
      h.a.attr("href", "/moodboard/").class("moodboard-entry-covers").attr("aria-label", "Explore the cover moodboard").children(
        ["cover-1", "cover-4", "cover-9"].map((id) => h.img.key(id).attr("src", `/moodboard/${id}.jpg`).attr("alt", "").attr("loading", "lazy")),
      ),
    ),
    h.section.class("wheel-library-entry").attr("aria-labelledby", "wheels-heading").children(
      h.p.class("eyebrow").children("Visual research / Automotive"),
      h.h2.attr("id", "wheels-heading").children(h.a.attr("href", "/wheels/").children("All stylings at a glance.")),
      h.p.children("A field guide to BMW wheels. From the catalogue to the cars that wear them."),
      h.a.attr("href", "/wheels/").children("Explore the wheel atlas ↗"),
    ),
    h.section.class("wheel-library-entry").attr("aria-labelledby", "foundations-heading").children(
      h.p.class("eyebrow").children("Interactive research / Computer science"),
      h.h2.attr("id", "foundations-heading").children(h.a.attr("href", foundationsHref).children("A computer science foundations map")),
      h.p.children("Sixteen study modules in four strands, breadth beyond systems, and project questions that route through the concepts."),
      h.a.attr("href", foundationsHref).children("Explore the foundations map"),
    ),
    h.section.class("wheel-library-entry").attr("aria-labelledby", "gpu-heading").children(
      h.p.class("eyebrow").children("Interactive research / Graphics"),
      h.h2.attr("id", "gpu-heading").children(h.a.attr("href", "/gpu/").attr("target", "_top").children("The GPU lab")),
      h.p.children("Dots, noise beams, image mosaics and a camera mirror. Hands-on experiments with WebGPU and TypeGPU."),
      h.a.attr("href", "/gpu/").attr("target", "_top").children("Explore the GPU experiments ↗"),
    ),
    h.section.attr("aria-labelledby", "reports-heading").children(
      h.div.class("section-heading").children(
        h.h2.attr("id", "reports-heading").children("Research library"),
        h.span.attr("role", "status").children(`${visible.length} of ${reports.length} reports`),
      ),
      h.label.attr("for", "library-query").children("Find a report"),
      h.input.attr("id", "library-query").attr("type", "search").value(model.query)
        .on("input", ({ value }) => ChangedQuery({ value })),
      visible.map((report) => h.article.key(report.id).class("report-card").children(
        h.p.class("eyebrow").children(formatDate(report.date), " · Agent-generated"),
        h.h2.children(h.a.attr("href", `/reports/${report.id}/`).children(report.title)),
        h.p.children(report.description),
        tagsView(report, h),
      )),
      Array.match(visible, {
        onEmpty: () => h.p.class("empty-state").children("No matching reports. Try another title or topic."),
        onNonEmpty: () => null,
      }),
    ),
  );
}

function reportView(model: Model, report: Report, h: HtmlBuilder<Message>) {
  const parent = model.reports.find((entry) => entry.id === report.parent);
  const supporting = model.reports.filter((entry) => entry.parent === report.id)
    .sort((a, b) => a.title.localeCompare(b.title));
  const header = (variant: HeaderVariant) => h.header.class(`report-header is-${variant.toLowerCase()}`).children(
    h.a.attr("href", "/").children("← Research library"),
    parent ? h.p.children(h.a.attr("href", `/reports/${parent.id}/`).children(`Part of: ${parent.title}`)) : null,
    h.p.class("eyebrow").children(
      `Agent-generated research · ${formatDate(report.date)}`,
      report.updated ? ` · updated ${formatDate(report.updated)}` : "",
    ),
    h.h1.children(report.title),
    h.p.class("lede").children(report.description),
    tagsView(report, h),
    h.p.class("notice").children("Generated with AI assistance. Claims may be incomplete or out of date. Check the linked sources before relying on them."),
  );
  return h.article.children(
    readerView(model, report, header, h),
    Array.match(supporting, {
      onEmpty: () => null,
      onNonEmpty: (notes) => h.details.class("supporting-notes").children(
        h.summary.children(`Supporting research (${notes.length} notes)`),
        h.ul.children(notes.map((note) => h.li.key(note.id).children(
          h.a.attr("href", `/reports/${note.id}/`).children(note.title),
        ))),
      ),
    }),
  );
}

function tagsView(report: Report, h: HtmlBuilder<Message>) {
  return Array.match(report.tags, {
    onEmpty: () => null,
    onNonEmpty: (tags) => h.ul.class("tags").attr("aria-label", "Topics").children(
      tags.map((tag) => h.li.key(tag).children(tag))),
  });
}
