import { shiftDay } from "../shared/timeline";
import { localDay } from "./route";
import { Message, Room } from "./room";
import type { Model } from "./room";
import "./timeline.css";

const DayInput = Room.fragment((h, input: { value: string; today: string }) =>
  h.input
    .class("day-input")
    .attr("type", "date")
    .attr("min", "1970-01-01")
    .attr("max", input.today)
    .attr("aria-label", "Pick a day")
    .value(input.value)
    .on("change", ({ value }) => Message.SelectedDay({ day: value })),
);

const Step = Room.fragment((h, input: { href: string | null; label: string; key: string }) =>
  input.href
    ? h.a
        .class("day-step")
        .attr("href", input.href)
        .attr("aria-keyshortcuts", input.key || undefined)
        .children(input.label)
    : h.span.class("day-step is-off").attr("aria-hidden", "true").children(input.label),
);

export const ListeningControls = Room.fragment((h, m: typeof Model.Type) => {
  const today = localDay(new Date());
  const latest = m.view !== "timeline";
  const day = latest ? today : m.day;
  return h.nav
    .class("timeline-days")
    .attr("aria-label", "Choose a day")
    .children(
      h.div.class("segmented").children(
        h.a
          .attr("href", "#/recent")
          .attr("aria-current", latest ? "page" : undefined)
          .children("Latest"),
        h.a
          .attr("href", `#/timeline?day=${day}`)
          .attr("aria-current", latest ? undefined : "page")
          .children("By day"),
      ),
      latest
        ? Step(h, { href: `#/timeline?day=${shiftDay(today, -1)}`, label: "← Yesterday", key: "[" })
        : Step(h, {
            href: day > "1970-01-01" ? `#/timeline?day=${shiftDay(day, -1)}` : null,
            label: "← Previous",
            key: "[",
          }),
      latest ? null : DayInput(h, { value: day, today }),
      latest
        ? null
        : Step(h, {
            href: day < today ? `#/timeline?day=${shiftDay(day, 1)}` : null,
            label: "Next →",
            key: "]",
          }),
    );
});
