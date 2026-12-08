import { Schema } from "effect";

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
