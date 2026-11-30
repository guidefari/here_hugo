import { Match, Option } from "effect";
import type { HtmlBuilder } from "../ui-types";
import type { Message, Model } from "../app";
import { breadthDetail, missingDetail, moduleDetail, routeDetail } from "./detail-view";
import { foundationsHref, moduleNumber, selectionFromPath, strandOf } from "./map";
import type { Selection } from "./map";
import { mapView } from "./map-view";
import { overviewDetail } from "./overview-view";
import { searchView } from "./search-view";
import { sourcesId, sourcesView } from "./sources-view";
import "./styles.css";

export function foundationsTitle(path: string): string {
  const name = Match.value(selectionFromPath(path)).pipe(Match.tagsExhaustive({
    Overview: () => "A computer science foundations map",
    Module: ({ module }) => `${moduleNumber(module)} ${module.title} | CS foundations`,
    Route: ({ route }) => `${route.question} | CS foundations`,
    Breadth: ({ area }) => `${area.title} | CS foundations`,
    Missing: () => "Not on this map | CS foundations",
  }));
  return `${name} | Guide Fari Research`;
}

export function foundationsView(model: Model, h: HtmlBuilder<Message>) {
  const selection = selectionFromPath(model.path);
  const isOverview = selection._tag === "Overview";
  return h.div.class("fm").children(
    isOverview ? introView(h) : trailView(selection, h),
    h.div.class(`fm-layout${isOverview ? "" : " has-detail"}`).children(
      h.div.class("fm-explore").children(searchView(model.foundationsQuery, h), mapView(selection, model.foundationsQuery, h)),
      h.div.class("fm-panel").children(detailView(selection, h)),
    ),
    sourcesView(h),
  );
}

function introView(h: HtmlBuilder<Message>) {
  return h.header.class("fm-intro").children(
    h.p.class("eyebrow").children("Interactive research / Computer science"),
    h.h1.children("A computer science foundations map"),
    h.p.class("fm-lede").children("Sixteen study modules in four strands, from proof and probability to reliability, plus breadth beyond the systems emphasis. Strong systems engineering, grounded in computer science."),
    h.p.class("notice").children(
      "Agent-written curriculum proposal. A learning map, not a record of completed study, a degree-equivalence programme, or an official curriculum. ",
      h.a.attr("href", `#${sourcesId}`).children("Sources and scope"),
    ),
  );
}

function trailView(selection: Selection, h: HtmlBuilder<Message>) {
  const here = Match.value(selection).pipe(Match.tagsExhaustive({
    Overview: () => "",
    Module: ({ module }) => Option.match(strandOf(module), {
      onNone: () => "Module",
      onSome: (strand) => strand.title,
    }),
    Route: () => "Project route",
    Breadth: () => "Breadth",
    Missing: () => "Not on this map",
  }));
  return h.header.class("fm-intro is-compact").children(
    h.h1.children(h.a.attr("href", foundationsHref).children("A computer science foundations map")),
    h.p.class("fm-trail").children(h.span.attr("aria-hidden", "true").children("/"), here),
  );
}

function detailView(selection: Selection, h: HtmlBuilder<Message>) {
  return Match.value(selection).pipe(Match.tagsExhaustive({
    Overview: () => overviewDetail(h),
    Module: ({ module }) => moduleDetail(module, h),
    Route: ({ route }) => routeDetail(route, h),
    Breadth: ({ area }) => breadthDetail(area, h),
    Missing: () => missingDetail(h),
  }));
}
