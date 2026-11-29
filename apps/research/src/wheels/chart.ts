import { Array, Option, Record } from "effect";
import { Html } from "@effect/ui/html";
import type { HtmlBuilder } from "../ui-types";
import { PressedWheelKey } from "../app";
import type { Message } from "../app";
import { catalogue, chartColumns, tileId, wheelHref } from "./catalogue";
import type { Wheel } from "./catalogue";

export function chartView(selected: Option.Option<Wheel>, h: HtmlBuilder<Message>) {
  const selectedIndex = Option.match(selected, {
    onNone: () => -1,
    onSome: (wheel) => catalogue.findIndex((entry) => entry.id === wheel.id),
  });
  const tabStop = Math.max(selectedIndex, 0);
  return h.nav.class("atlas-chart").attr("aria-label", "Wheel chart")
    .on("keydown", (event) => chartKey(event, selectedIndex), { preventDefault: true }).children(
      h.ol.class("chart-grid").children(catalogue.map((wheel, index) => h.li.key(wheel.id).children(
        h.a.attr("id", tileId(wheel)).ref(Html.ref(tileId(wheel), "a")).attr("href", wheelHref(wheel))
          .class(`chart-tile is-${wheel.identification.toLowerCase()}`)
          .attr("aria-label", `${wheel.label}: ${wheel.name}`)
          .attr("aria-current", index === selectedIndex ? "page" : "false")
          .attr("tabindex", index === tabStop ? "0" : "-1").attr("title", `${wheel.label}: ${wheel.name}`).children(
            h.img.attr("src", wheel.tile).attr("alt", "").attr("width", "71").attr("height", "88").attr("decoding", "async"),
            h.span.class("chart-tile-number").attr("aria-hidden", "true").children(tileNumber(wheel)),
          ),
      ))),
      h.p.class("chart-hint").children(
        h.span.class("chart-legend").children("? unnumbered on the sheet"),
        h.span.class("chart-legend").children("CSL extra reference"),
        h.span.children("Arrow keys move through the chart"),
      ),
    );
}

function tileNumber(wheel: Wheel): string {
  if (wheel.identification === "Reference") { return "CSL"; }
  return wheel.number || "?";
}

function chartKey(event: Html.KeyPayload, index: number): Message | undefined {
  if (event.alt || event.ctrl || event.meta || event.shift || event.composing) { return undefined; }
  const count = catalogue.length;
  const moves: { readonly [key: string]: number } = {
    ArrowRight: (index + 1) % count,
    ArrowLeft: index < 0 ? count - 1 : (index - 1 + count) % count,
    ArrowDown: index < 0 ? 0 : (index + chartColumns) % count,
    ArrowUp: index < 0 ? count - chartColumns : (index - chartColumns + count) % count,
    Home: 0,
    End: count - 1,
  };
  return Option.getOrUndefined(Option.flatMap(Record.get(moves, event.key), (position) =>
    Option.map(Array.get(catalogue, position), (wheel) => PressedWheelKey({ href: wheelHref(wheel) }))));
}
