import { Array, Option } from "effect";
import { Html } from "@effect/ui/html";
import type { HtmlBuilder } from "../ui-types";
import type { Message } from "../app";
import { breadth, routes } from "./curriculum";
import type { BreadthArea, Module, ProjectRoute } from "./curriculum";
import {
  breadthHref, buildsOn, detailHeadingId, findModule, foundationsHref, helpfulFirst, moduleHref, moduleLabel,
  moduleNumber, neighbours, passesWith, routeHref, routesThrough, stepNumbers, strandOf,
} from "./map";
import { mapId } from "./map-view";

const title = (text: string, h: HtmlBuilder<Message>) =>
  h.h2.attr("id", detailHeadingId).ref(Html.ref(detailHeadingId, "h2")).attr("tabindex", "-1").class("fm-detail-title").children(text);
const backToMap = (h: HtmlBuilder<Message>) =>
  h.a.class("fm-back").attr("href", `#${mapId}`).children("Back to the map");

export function moduleDetail(module: Module, h: HtmlBuilder<Message>) {
  const strand = strandOf(module);
  return h.article.class("fm-detail").attr("aria-labelledby", detailHeadingId).children(
    h.p.class("fm-kicker").children(`Module ${moduleNumber(module)}`, Option.match(strand, { onNone: () => "", onSome: (entry) => ` · ${entry.title}` })),
    title(module.title, h),
    h.p.class("fm-question").children(h.span.children("Central question"), module.question),
    h.h3.children("Topics"),
    h.ul.class("fm-topics").children(module.topics.map((topic) => h.li.key(topic).children(topic))),
    h.h3.children("Experiment"),
    h.p.class("fm-experiment").children(module.experiment),
    h.section.class("fm-connections").attr("aria-labelledby", "fm-connections-title").children(
      h.h3.attr("id", "fm-connections-title").children("How it connects"),
      h.h4.children("Useful preparation"),
      h.p.children(module.preparation),
      moduleLinks("Helps first on this map", helpfulFirst(module), "Nothing else on the map is named as preparation.", h),
      moduleLinks("Builds on it", buildsOn(module), "No other module names this one as preparation.", h),
      routesThroughView(module, h),
      passesView(module, h),
      Option.match(strand, {
        onNone: () => null,
        onSome: (entry) => h.p.class("fm-areas").children("Related CS2023 knowledge areas for this strand: ", entry.knowledgeAreas.join("; "), "."),
      }),
    ),
    pagerView(module, h),
    backToMap(h),
  );
}

function moduleLinks(heading: string, linked: ReadonlyArray<Module>, empty: string, h: HtmlBuilder<Message>) {
  return h.div.class("fm-linked").children(
    h.h4.children(heading),
    Array.match(linked, {
      onEmpty: () => h.p.class("fm-quiet").children(empty),
      onNonEmpty: (entries) => h.ul.class("fm-link-list").children(entries.map((entry) => h.li.key(entry.id).children(
        h.a.attr("href", moduleHref(entry)).children(moduleLabel(entry)),
      ))),
    }),
  );
}

function routesThroughView(module: Module, h: HtmlBuilder<Message>) {
  return h.div.class("fm-linked").children(
    h.h4.children("Project routes through it"),
    Array.match(routesThrough(module), {
      onEmpty: () => h.p.class("fm-quiet").children("None of the listed project routes passes through this module."),
      onNonEmpty: (entries) => h.ul.class("fm-link-list").children(entries.map((route) => h.li.key(route.id).children(
        h.a.attr("href", routeHref(route)).children(route.question),
        h.span.class("fm-quiet").children(` ${stepLabel(stepNumbers(route, module))}`),
      ))),
    }),
  );
}

function stepLabel(steps: ReadonlyArray<number>): string {
  return `${steps.length === 1 ? "step" : "steps"} ${steps.join(", ")}`;
}

function passesView(module: Module, h: HtmlBuilder<Message>) {
  return h.div.class("fm-linked").children(
    h.h4.children("In the study passes"),
    Array.match(passesWith(module), {
      onEmpty: () => h.p.class("fm-quiet").children("Not named in a pass. Reach it through a project route or a related module."),
      onNonEmpty: (entries) => h.ul.class("fm-link-list").children(entries.map((pass) => h.li.key(`pass-${pass.number}`).children(
        `Pass ${pass.number}: ${pass.title}`,
        pass.alongside.includes(module.id) && !pass.modules.includes(module.id)
          ? h.span.class("fm-quiet").children(" (continued alongside)") : null,
      ))),
    }),
  );
}

function pagerView(module: Module, h: HtmlBuilder<Message>) {
  const { previous, next } = neighbours(module);
  return h.nav.class("fm-pager").attr("aria-label", "Module sequence").children(
    Option.match(previous, {
      onNone: () => h.span,
      onSome: (entry) => h.a.attr("href", moduleHref(entry)).class("fm-pager-previous").children(
        h.span.children("Previous module"), " ", h.strong.children(moduleLabel(entry)),
      ),
    }),
    Option.match(next, {
      onNone: () => h.span,
      onSome: (entry) => h.a.attr("href", moduleHref(entry)).class("fm-pager-next").children(
        h.span.children("Next module"), " ", h.strong.children(moduleLabel(entry)),
      ),
    }),
  );
}

export function routeDetail(route: ProjectRoute, h: HtmlBuilder<Message>) {
  return h.article.class("fm-detail").attr("aria-labelledby", detailHeadingId).children(
    h.p.class("fm-kicker").children("Project route"),
    title(route.question, h),
    h.p.children("Each step links to the module where this map studies the concept."),
    h.ol.class("fm-route").children(route.steps.map((step, index) => h.li.key(`${index}-${step.module}`).children(
      h.span.class("fm-route-step").attr("aria-hidden", "true").children(`${index + 1}`),
      h.div.children(
        h.strong.children(step.concept),
        Option.match(findModule(step.module), {
          onNone: () => null,
          onSome: (module) => h.a.attr("href", moduleHref(module)).children(`Module ${moduleLabel(module)}`),
        }),
      ),
    ))),
    h.h3.children("Evidence of understanding"),
    h.p.children(route.evidence),
    h.p.class("fm-note").children("Projects test understanding; they do not establish coverage on their own. A working deployment can coexist with gaps in proof, algorithm analysis, or computer architecture."),
    h.h3.children("Other project questions"),
    h.ul.class("fm-link-list").children(Array.filter(routes, (other) => other.id !== route.id).map((other) =>
      h.li.key(other.id).children(h.a.attr("href", routeHref(other)).children(other.question)))),
    backToMap(h),
  );
}

export function breadthDetail(area: BreadthArea, h: HtmlBuilder<Message>) {
  return h.article.class("fm-detail").attr("aria-labelledby", detailHeadingId).children(
    h.p.class("fm-kicker").children("Breadth"),
    title(area.title, h),
    h.dl.class("fm-facts").children(
      h.dt.children("An introductory foothold"), h.dd.children(area.foothold),
      h.dt.children("Connection back to systems"), h.dd.children(area.connection),
    ),
    h.p.children("The systems emphasis determines depth, not the outer boundary of computer science. Breadth subjects deserve both explicit study and recurring questions inside the core modules. Pass 5 pairs one with a real question."),
    h.h3.children("Other breadth areas"),
    h.ul.class("fm-link-list").children(Array.filter(breadth, (other) => other.id !== area.id).map((other) =>
      h.li.key(other.id).children(h.a.attr("href", breadthHref(other)).children(other.title)))),
    backToMap(h),
  );
}

export function missingDetail(h: HtmlBuilder<Message>) {
  return h.article.class("fm-detail").attr("aria-labelledby", detailHeadingId).children(
    title("Not on this map.", h),
    h.p.children("That module, route, or breadth area does not exist here."),
    h.a.attr("href", foundationsHref).children("Back to the foundations map"),
  );
}
