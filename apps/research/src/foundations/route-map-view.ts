import { Option } from "effect";
import type { HtmlBuilder } from "../ui-types";
import type { Message } from "../app";
import { strands } from "./curriculum";
import type { ProjectRoute, StrandId } from "./curriculum";
import { findModule } from "./map";

const laneNames: Record<StrandId, string> = {
  theory: "Theory",
  machines: "Machines",
  state: "State",
  engineering: "Trust",
};

const laneTop = 78;
const laneGap = 40;
const firstStop = 150;
const stopGap = 128;

type Stop = { readonly x: number; readonly y: number; readonly concept: string };

export function routeMapView(route: ProjectRoute, h: HtmlBuilder<Message>) {
  const stops = route.steps.flatMap((step, index): ReadonlyArray<Stop> => Option.match(findModule(step.module), {
    onNone: () => [],
    onSome: (module) => [{
      x: firstStop + index * stopGap,
      y: laneTop + strands.findIndex((strand) => strand.id === module.strand) * laneGap,
      concept: step.concept,
    }],
  }));
  const width = firstStop + (route.steps.length - 1) * stopGap + 90;
  const height = laneTop + (strands.length - 1) * laneGap + 26;
  const line = stops.map((stop, index) => {
    const previous = stops[index - 1];
    if (!previous) return `M${stop.x} ${stop.y}`;
    const bend = (stop.x - previous.x) / 2;
    return `C${previous.x + bend} ${previous.y} ${stop.x - bend} ${stop.y} ${stop.x} ${stop.y}`;
  }).join(" ");
  return h.div.class("d-scroll fm-route-map").attr("tabindex", "0").attr("role", "group")
    .attr("aria-label", "Route map, scrolls sideways on small screens").children(
      h.svg.class("d-svg").attr("viewBox", `0 0 ${width} ${height}`).attr("role", "img")
        .attr("aria-label", `${route.question} The route crosses ${new Set(stops.map((stop) => stop.y)).size} of the four strands in ${stops.length} steps.`)
        .style({ "--d-min": `${Math.max(22, route.steps.length * 6 + 6)}rem` })
        .children(
          strands.map((strand, index) => {
            const y = laneTop + index * laneGap;
            return h.g.key(strand.id).children(
              h.path.attr("d", `M110 ${y} H${width - 10}`).attr("class", "e is-faint"),
              h.circle.attr("cx", "8").attr("cy", String(y)).attr("r", "5").attr("class", `fm-lane-dot is-${strand.id}`),
              h.svgText.attr("x", "20").attr("y", String(y + 4)).attr("class", "t-kicker").children(laneNames[strand.id]),
            );
          }),
          h.path.attr("d", line).attr("class", "e is-accent fm-route-line"),
          stops.map((stop, index) => h.g.key(`stop-${index}`).children(
            wrap(stop.concept, 17).map((text, line) => h.svgText.key(`label-${line}`)
              .attr("x", String(stop.x)).attr("y", String(16 + line * 14)).attr("text-anchor", "middle")
              .attr("class", line === 0 ? "t-sub fm-stop-label" : "t-sub").children(text)),
            h.path.attr("d", `M${stop.x} ${16 + 3 * 14 - 4} V${stop.y - 14}`).attr("class", "e is-faint is-dashed"),
            h.circle.attr("cx", String(stop.x)).attr("cy", String(stop.y)).attr("r", "12").attr("class", "fm-stop"),
            h.svgText.attr("x", String(stop.x)).attr("y", String(stop.y + 4)).attr("text-anchor", "middle")
              .attr("class", "t t-mono fm-stop-number").children(String(index + 1)),
          )),
        ),
    );
}

function wrap(text: string, limit: number): ReadonlyArray<string> {
  const lines = text.split(" ").reduce<ReadonlyArray<string>>((acc, word) => {
    const last = acc.at(-1);
    if (last !== undefined && `${last} ${word}`.length <= limit) return [...acc.slice(0, -1), `${last} ${word}`];
    return [...acc, word];
  }, []);
  return lines.length > 3 ? [...lines.slice(0, 2), `${lines.slice(2).join(" ")}`] : lines;
}
