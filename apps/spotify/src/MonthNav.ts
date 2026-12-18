import { Room } from "./room";
import type { Model } from "./room";
import { monthLabel, monthsSince, routeHref } from "./route";
import type { View } from "./route";

export const MonthNav = Room.fragment(
  (h, input: { m: typeof Model.Type; view: typeof View.Type }) => {
    const months = monthsSince(input.m.entities?.earliest ?? null, new Date());
    if (!months.includes(input.m.month)) {
      months.push(input.m.month);
    }
    return h.nav
      .class("month-nav")
      .attr("aria-label", "Month")
      .children(
        ...months.map((month) =>
          h.a
            .key(month)
            .attr("href", routeHref(input.view, month))
            .attr("aria-current", month === input.m.month ? "page" : undefined)
            .children(monthLabel(month)),
        ),
      );
  },
);
