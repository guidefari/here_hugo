import type { Html, HtmlBuilder } from "./ui-types";
import { Html as HtmlView } from "effect/ui/html";
import { ClickedContents, Message, Model } from "./app";
import { Report } from "./report";
import { readingPosition } from "./reader";
import { RenderReportMarkup } from "./report-markup";
import { pileupLabView } from "./pileup/view";

export type HeaderVariant = "Full" | "Compact";
type Chapter = Report["chapters"][number];
export const PILEUP_LAB_MARKER = '<div data-interactive="pileup-lab"></div>';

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
            const splitAt = slice.indexOf(PILEUP_LAB_MARKER);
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
            if (splitAt === -1) {
              return base.onMount(RenderReportMarkup({ html: slice }));
            }
            const before = slice.slice(0, splitAt);
            const after = slice.slice(splitAt + PILEUP_LAB_MARKER.length);
            return base.children(
              h.div.onMount(RenderReportMarkup({ html: before })),
              pileupLabView(model, h),
              h.div.onMount(RenderReportMarkup({ html: after })),
            );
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
