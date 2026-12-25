import type { Html, HtmlBuilder } from "./ui-types";
import { Html as HtmlView } from "effect/ui/html";
import { ClickedContents, Message, Model } from "./app";
import { Report } from "./report";
import { readingPosition } from "./reader";
import { RenderReportMarkup } from "./report-markup";
import { pileupLabView } from "./pileup/view";
import { yieldTraceView } from "./yield-trace/view";

export type HeaderVariant = "Full" | "Compact";
type Chapter = Report["chapters"][number];
export const PILEUP_LAB_MARKER = '<div data-interactive="pileup-lab"></div>';
const INTERACTIVE_MARKER =
  /<div data-interactive="([^"]+)"(?:\s+data-scenario="([^"]+)")?><\/div>/g;

export type ChapterSegment =
  | { readonly kind: "html"; readonly html: string }
  | {
      readonly kind: "widget";
      readonly widget: string;
      readonly scenario: string;
      readonly raw: string;
    };

export function splitInteractiveMarkup(slice: string): ReadonlyArray<ChapterSegment> | null {
  const matches = [...slice.matchAll(INTERACTIVE_MARKER)];
  if (matches.length === 0) {
    return null;
  }
  const segments: Array<ChapterSegment> = [];
  let cursor = 0;
  for (const match of matches) {
    const start = match.index ?? 0;
    if (start > cursor) {
      segments.push({ kind: "html", html: slice.slice(cursor, start) });
    }
    segments.push({
      kind: "widget",
      widget: match[1] ?? "",
      scenario: match[2] ?? "two-way",
      raw: match[0],
    });
    cursor = start + match[0].length;
  }
  if (cursor < slice.length) {
    segments.push({ kind: "html", html: slice.slice(cursor) });
  }
  return segments;
}

function renderChapterParts(
  model: Model,
  slice: string,
  h: HtmlBuilder<Message>,
): ReadonlyArray<Html> | null {
  const segments = splitInteractiveMarkup(slice);
  if (segments === null) {
    return null;
  }
  return segments.map((segment, index) => {
    if (segment.kind === "html") {
      return h.div.key(`md:${index}`).onMount(RenderReportMarkup({ html: segment.html }));
    }
    if (segment.widget === "pileup-lab") {
      return pileupLabView(model, h);
    }
    if (segment.widget === "yield-trace") {
      return yieldTraceView(model, segment.scenario, h);
    }
    return h.div.key(`raw:${index}`).onMount(RenderReportMarkup({ html: segment.raw }));
  });
}

export function readerView(
  model: Model,
  report: Report,
  header: (variant: HeaderVariant) => Html,
  h: HtmlBuilder<Message>,
) {
  const { index, chapter, previous, next } = readingPosition(report, model.anchor);
  if (!chapter) {
    return h.div
      .key(report.id)
      .children(
        header("Full"),
        h.div.class("prose").onMount(RenderReportMarkup({ html: report.html })),
      );
  }
  return h.div.class("reader-layout").children(
    contentsView(report, index, chapter, model.contents === "Expanded", h),
    h.div.class("reader-main").children(
      header(index === 0 ? "Full" : "Compact"),
      h.section
        .class("chapter")
        .attr("aria-label", "Current chapter")
        .children(
          progressView(report, index, h),
          report.chapters.map((entry) => {
            const slice = report.html.slice(entry.start, entry.end);
            const parts = renderChapterParts(model, slice, h);
            const base = h.div
              .key(`${report.id}:${entry.slug}`)
              .class("prose chapter-content")
              .ref(
                HtmlView.ref(
                  entry.slug === chapter.slug ? model.anchor || "reading-overview" : entry.slug,
                  "div",
                ),
              )
              .attr("hidden", entry.slug !== chapter.slug ? "" : undefined)
              .attr("id", entry.slug === "reading-overview" ? "reading-overview" : undefined)
              .attr("tabindex", "-1");
            if (parts === null) {
              return base.onMount(RenderReportMarkup({ html: slice }));
            }
            return base.children(...parts);
          }),
          paginationView(previous, next, h),
        ),
    ),
  );
}

function contentsView(
  report: Report,
  index: number,
  chapter: Chapter,
  expanded: boolean,
  h: HtmlBuilder<Message>,
) {
  return h.nav
    .class(`contents ${expanded ? "is-expanded" : ""}`)
    .attr("aria-label", "On this page")
    .children(
      h.h2.class("contents-title").children("Reading map"),
      h.button
        .attr("type", "button")
        .class("contents-toggle")
        .on("click", ClickedContents())
        .attr("aria-expanded", `${expanded}`)
        .attr("aria-controls", "chapter-map")
        .attr(
          "aria-label",
          `Reading map, chapter ${index + 1} of ${report.chapters.length}: ${chapter.title}`,
        )
        .children(
          h.span
            .class("contents-toggle-count")
            .children(`${index + 1} / ${report.chapters.length}`),
          h.span.class("contents-toggle-title").children(chapter.title),
          h.span.class("contents-toggle-action").children("Reading map"),
        ),
      h.ol.attr("id", "chapter-map").children(
        report.chapters.map((entry) =>
          h.li.key(entry.slug).children(
            h.a
              .attr("href", `#${entry.slug}`)
              .attr("aria-current", entry.slug === chapter.slug ? "step" : "false")
              .children(entry.title),
          ),
        ),
      ),
    );
}

function progressView(report: Report, index: number, h: HtmlBuilder<Message>) {
  return h.div
    .class("chapter-progress")
    .children(
      h.p.children(`Chapter ${index + 1} of ${report.chapters.length}`),
      h.ol
        .attr("aria-hidden", "true")
        .children(
          report.chapters.map((entry, position) =>
            h.li.key(entry.slug).class(progressState(position, index)),
          ),
        ),
      report.chapters.length > 1
        ? h.span
            .class("chapter-keys")
            .attr("aria-hidden", "true")
            .children(h.kbd.children("←"), h.kbd.children("→"))
        : null,
    );
}

function progressState(position: number, current: number) {
  if (position < current) {
    return "is-read";
  }
  if (position === current) {
    return "is-current";
  }
  return "is-unread";
}

function paginationView(
  previous: Chapter | undefined,
  next: Chapter | undefined,
  h: HtmlBuilder<Message>,
) {
  return h.nav
    .class("chapter-pagination")
    .attr("aria-label", "Chapter navigation")
    .children(
      previous
        ? h.a
            .attr("href", `#${previous.slug}`)
            .class("chapter-previous")
            .attr("aria-label", `Previous chapter: ${previous.title}`)
            .attr("aria-keyshortcuts", "ArrowLeft")
            .children(h.span.children("← Previous"), h.strong.children(previous.title))
        : h.span,
      next
        ? h.a
            .attr("href", `#${next.slug}`)
            .class("chapter-next")
            .attr("aria-label", `Next chapter: ${next.title}`)
            .attr("aria-keyshortcuts", "ArrowRight")
            .children(h.span.children("Next chapter →"), h.strong.children(next.title))
        : h.a
            .attr("href", "/")
            .class("chapter-next")
            .children(h.span.children("Finished"), h.strong.children("Back to the library")),
    );
}
