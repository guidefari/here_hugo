import { Array, Match, String } from "effect";
import { Html } from "@effect/ui/html";
import type { HtmlBuilder } from "../ui-types";
import type { Message } from "../app";
import { breadth, routes, strands } from "./curriculum";
import type { BreadthArea, Module, ProjectRoute, Strand } from "./curriculum";
import {
  breadthHref, breadthMatches, moduleHref, moduleMatches, moduleNumber, modulesIn, normalizeQuery,
  relationTo, routeHref, stepNumbers,
} from "./map";
import type { Selection } from "./map";

export const mapId = "foundations-map";

type Tile = { readonly state: string; readonly marks: ReadonlyArray<string>; readonly isCurrent: boolean };

export function mapView(selection: Selection, query: string, h: HtmlBuilder<Message>) {
  return h.section.attr("id", mapId).ref(Html.ref(mapId, "section")).class("fm-map").attr("aria-labelledby", "fm-map-heading").attr("tabindex", "-1").children(
    h.h2.attr("id", "fm-map-heading").class("fm-band-title").children("Sixteen modules in four strands"),
    h.ul.class("fm-strands").children(strands.map((strand) => h.li.key(strand.id)
      .class(`fm-strand is-${strand.id}${isSelectedStrand(selection, strand) ? " is-active" : ""}`)
      .children(strandView(strand, selection, query, h)))),
    legendView(selection, h),
    breadthBand(selection, query, h),
    routesBand(selection, h),
  );
}

function strandView(strand: Strand, selection: Selection, query: string, h: HtmlBuilder<Message>) {
  return h.div.class("fm-strand-body").children(
    h.h3.class("fm-strand-title").children(strand.title),
    h.p.class("fm-strand-purpose").children(strand.contribution),
    h.ol.class("fm-modules").children(modulesIn(strand).map((module) => {
      const tile = moduleTile(module, selection, query);
      return h.li.key(module.id).children(
        h.a.attr("href", moduleHref(module)).class(`fm-module ${tile.state}`)
          .attr("aria-current", tile.isCurrent ? "page" : "false").children(
          h.span.class("fm-module-number").children(moduleNumber(module)),
          " ",
          h.span.class("fm-module-name").children(module.short),
          " ",
          marksView(tile.marks, h),
        ),
      );
    })),
  );
}

function marksView(marks: ReadonlyArray<string>, h: HtmlBuilder<Message>) {
  return Array.match(marks, {
    onEmpty: () => null,
    onNonEmpty: (labels) => h.span.class("fm-marks").children(Array.intersperse(labels.map((label) => h.span.class("fm-mark").children(label)), " ")),
  });
}

function moduleTile(module: Module, selection: Selection, query: string): Tile {
  const searching = String.isNonEmpty(normalizeQuery(query));
  const matched = moduleMatches(module, query);
  const searchMarks = matched ? ["Match"] : [];
  const searchState = searching && !matched ? " is-dimmed" : "";
  return Match.value(selection).pipe(
    Match.withReturnType<Tile>(),
    Match.tagsExhaustive({
      Module: ({ module: selected }) => {
        const relation = relationTo(selected, module);
        return {
          state: `is-${relation.toLowerCase()}${searchState}`,
          marks: [...relationMarks(relation), ...searchMarks],
          isCurrent: relation === "Selected",
        };
      },
      Route: ({ route }) => {
        const steps = stepNumbers(route, module);
        return {
          state: `${Array.isReadonlyArrayNonEmpty(steps) ? "is-on-route" : "is-unrelated"}${searchState}`,
          marks: [...stepMarks(steps), ...searchMarks],
          isCurrent: false,
        };
      },
      Overview: () => ({ state: `is-neutral${searchState}`, marks: searchMarks, isCurrent: false }),
      Breadth: () => ({ state: `is-neutral${searchState}`, marks: searchMarks, isCurrent: false }),
      Missing: () => ({ state: `is-neutral${searchState}`, marks: searchMarks, isCurrent: false }),
    }),
  );
}

function relationMarks(relation: ReturnType<typeof relationTo>): ReadonlyArray<string> {
  return Match.value(relation).pipe(
    Match.withReturnType<ReadonlyArray<string>>(),
    Match.when("Selected", () => ["Selected"]),
    Match.when("HelpsFirst", () => ["Helps first"]),
    Match.when("BuildsOn", () => ["Builds on it"]),
    Match.when("Unrelated", () => []),
    Match.exhaustive,
  );
}

function stepMarks(steps: ReadonlyArray<number>): ReadonlyArray<string> {
  return Array.match(steps, {
    onEmpty: () => [],
    onNonEmpty: (numbers) => [`${numbers.length === 1 ? "Step" : "Steps"} ${numbers.join(", ")}`],
  });
}

function isSelectedStrand(selection: Selection, strand: Strand): boolean {
  return selection._tag === "Module" && selection.module.strand === strand.id;
}

function legendView(selection: Selection, h: HtmlBuilder<Message>) {
  return h.div.class("fm-legend").children(
    Match.value(selection).pipe(
      Match.tagsExhaustive({
        Module: () => h.p.children(
          h.strong.children("Helps first"), " marks useful preparation named by the selected module, not a gate. ",
          h.strong.children("Builds on it"), " marks modules that name the selected one as useful preparation.",
        ),
        Route: () => h.p.children("Step numbers follow the project question through the modules where this map studies each concept."),
        Overview: () => h.p.children("Numbers are stable references, not a compulsory teaching order. Select a module to see what helps first and what builds on it."),
        Breadth: () => h.p.children("Numbers are stable references, not a compulsory teaching order."),
        Missing: () => h.p.children("Numbers are stable references, not a compulsory teaching order."),
      }),
    ),
  );
}

function breadthBand(selection: Selection, query: string, h: HtmlBuilder<Message>) {
  const searching = String.isNonEmpty(normalizeQuery(query));
  return h.div.class("fm-band").children(
    h.h3.attr("id", "fm-breadth-title").class("fm-band-title").children("Breadth beyond the systems emphasis"),
    h.ul.class("fm-breadth").children(breadth.map((area) => {
      const matched = breadthMatches(area, query);
      return h.li.key(area.id).children(
        h.a.attr("href", breadthHref(area)).class(`fm-chip${searching && !matched ? " is-dimmed" : ""}`)
          .attr("aria-current", isSelectedBreadth(selection, area) ? "page" : "false")
          .children(area.title, matched ? " " : "", matched ? h.span.class("fm-mark").children("Match") : null),
      );
    })),
  );
}

function isSelectedBreadth(selection: Selection, area: BreadthArea): boolean {
  return selection._tag === "Breadth" && selection.area.id === area.id;
}

function routesBand(selection: Selection, h: HtmlBuilder<Message>) {
  return h.div.class("fm-band").children(
    h.h3.class("fm-band-title").children("Start from a project question"),
    h.ul.class("fm-routes").children(routes.map((route) => h.li.key(route.id).children(
      h.a.attr("href", routeHref(route)).class("fm-route-link")
        .attr("aria-current", isSelectedRoute(selection, route) ? "page" : "false").children(route.question),
    ))),
  );
}

function isSelectedRoute(selection: Selection, route: ProjectRoute): boolean {
  return selection._tag === "Route" && selection.route.id === route.id;
}
