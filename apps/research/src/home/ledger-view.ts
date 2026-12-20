import { Array } from "effect";
import type { HtmlBuilder } from "../ui-types";
import { ChangedQuery } from "../app";
import type { Message, Model } from "../app";
import type { Report } from "../report";

type Month = {
  readonly key: string;
  readonly label: string;
  readonly reports: ReadonlyArray<Report>;
};

export function ledgerView(model: Model, h: HtmlBuilder<Message>) {
  const reports = model.reports;
  const query = model.query.trim().toLowerCase();
  const visible = reports.filter((report) =>
    `${report.title} ${report.description} ${report.tags.join(" ")}`.toLowerCase().includes(query),
  );
  return h.section
    .class("ledger")
    .attr("id", "library")
    .attr("aria-labelledby", "reports-heading")
    .children(
      h.div.class("ledger-aside").children(
        h.p.class("ledger-kicker").children(h.span.children("01"), "Library"),
        h.h2.attr("id", "reports-heading").children("Research library"),
        h.span
          .class("ledger-count")
          .attr("role", "status")
          .children(`${visible.length} of ${reports.length} reports and notes`),
        h.label.attr("for", "library-query").children("Find a report or note"),
        h.input
          .attr("id", "library-query")
          .attr("type", "search")
          .attr("placeholder", "Title, topic or tag")
          .value(model.query)
          .on("input", ({ value }) => ChangedQuery({ value })),
      ),
      h.div.class("ledger-months").children(
        months(visible).map((month) =>
          h.section
            .key(month.key)
            .class("ledger-month")
            .attr("aria-label", month.label)
            .children(
              h.h3.class("ledger-month-title").children(month.label),
              h.ol
                .class("ledger-rows")
                .children(month.reports.map((report) => rowView(model, report, h))),
            ),
        ),
        Array.match(visible, {
          onEmpty: () =>
            h.p
              .class("empty-state")
              .children("No matching reports or notes. Try another title or topic."),
          onNonEmpty: () => null,
        }),
      ),
    );
}

function rowView(model: Model, report: Report, h: HtmlBuilder<Message>) {
  const notes = model.reports.filter((entry) => entry.parent === report.id).length;
  const parent = model.reports.find((entry) => entry.id === report.parent);
  return h.li
    .key(report.id)
    .class("ledger-row")
    .children(
      h.time
        .class("ledger-day")
        .attr("datetime", report.date)
        .children(h.span.children(dayOf(report.date)), h.small.children(weekdayOf(report.date))),
      h.div.class("ledger-entry").children(
        h.h4.children(h.a.attr("href", `/reports/${report.id}/`).children(report.title)),
        h.p.children(report.description),
        h.p.class("ledger-meta").children(
          parent ? h.span.class("ledger-notes").children(`Source note in ${parent.title}`) : null,
          report.tags.map((tag) => h.span.key(tag).class("ledger-tag").children(tag)),
          notes > 0 ? h.span.class("ledger-notes").children(`${notes} source notes`) : null,
        ),
      ),
    );
}

function months(reports: ReadonlyArray<Report>): ReadonlyArray<Month> {
  const groups = new Map<string, ReadonlyArray<Report>>();
  for (const report of reports) {
    const key = report.date.slice(0, 7);
    groups.set(key, [...(groups.get(key) ?? []), report]);
  }
  return [...groups].map(([key, entries]) => ({
    key,
    label: new Date(`${key}-01`).toLocaleDateString("en-GB", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }),
    reports: entries,
  }));
}

function dayOf(date: string): string {
  return new Date(date).toLocaleDateString("en-GB", { day: "2-digit", timeZone: "UTC" });
}

function weekdayOf(date: string): string {
  return new Date(date).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
}
