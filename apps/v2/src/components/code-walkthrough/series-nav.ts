import { Schema } from "effect";
import type { Html } from "effect/ui/html";

export const SeriesDay = Schema.Struct({
  href: Schema.String,
  title: Schema.String,
  current: Schema.Boolean,
});

export const SeriesNav = Schema.Struct({
  label: Schema.String,
  days: Schema.Array(SeriesDay),
});

export type SeriesNav = typeof SeriesNav.Type;
export type SeriesDay = typeof SeriesDay.Type;

export interface AdjacentDays {
  readonly previous: SeriesDay | undefined;
  readonly next: SeriesDay | undefined;
}

export function adjacentDays(series: SeriesNav | undefined): AdjacentDays {
  const days = series?.days ?? [];
  const current = days.findIndex((day) => day.current);
  if (current === -1) {
    return { previous: undefined, next: undefined };
  }
  return { previous: days[current - 1], next: days[current + 1] };
}

export function seriesDaysView<Msg>(h: Html.H<Msg>, series: SeriesNav) {
  return h.nav
    .class("walkthrough-days")
    .attr("aria-label", series.label)
    .children(
      h.span.class("walkthrough-days-label").attr("aria-hidden", "true").children("Day"),
      h.ol.children(
        series.days.map((day, index) =>
          h.li.key(day.href).children(
            h.a
              .attr("href", day.href)
              .attr("title", day.title)
              .attr("aria-label", `Day ${index + 1}: ${day.title}`)
              .attr("aria-current", day.current ? "page" : undefined)
              .children(String(index + 1)),
          ),
        ),
      ),
    );
}
