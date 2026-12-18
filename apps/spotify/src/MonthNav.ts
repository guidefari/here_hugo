import { Message, Room } from "./room";
import type { Model } from "./room";
import { monthLabel, monthsSince, routeHref } from "./route";
import type { EntityKind } from "../../../packages/spotify-api/listening";

export const MonthNav = Room.fragment(
  (h, input: { m: typeof Model.Type; view: typeof EntityKind.Type }) => {
    const months = monthsSince(input.m.entitiesEarliest, new Date());
    if (!months.includes(input.m.month)) {
      months.push(input.m.month);
    }
    const years = new Map<string, string>();
    for (const month of months) {
      const year = month.slice(0, 4);
      if (!years.has(year)) {
        years.set(year, month);
      }
    }
    const selectedYear = input.m.month.slice(0, 4);
    const selectedMonths = months.filter((month) => month.startsWith(selectedYear));
    const selectMonth = ({ value }: { readonly value: string }) =>
      Message.SelectedMonth({ view: input.view, month: value });
    return h.nav
      .class("month-nav")
      .attr("aria-label", "Month")
      .children(
        h.select
          .attr("aria-label", "Jump to year")
          .value(years.get(selectedYear) ?? input.m.month)
          .on("change", selectMonth)
          .children(
            ...[...years].map(([year, month]) =>
              h.option.key(year).attr("value", month).children(year),
            ),
          ),
        h.select
          .class("month-picker")
          .attr("aria-label", "Jump to month")
          .value(input.m.month)
          .on("change", selectMonth)
          .children(
            ...selectedMonths.map((month) =>
              h.option.key(month).attr("value", month).children(monthLabel(month)),
            ),
          ),
        ...selectedMonths.map((month) =>
          h.a
            .key(month)
            .attr("href", routeHref(input.view, month))
            .attr("aria-label", monthLabel(month))
            .attr("aria-current", month === input.m.month ? "page" : undefined)
            .children(monthLabel(month, "short")),
        ),
      );
  },
);
