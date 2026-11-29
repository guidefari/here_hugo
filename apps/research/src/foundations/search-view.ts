import { Array, String } from "effect";
import { Html } from "@effect/ui/html";
import type { HtmlBuilder } from "../ui-types";
import { ChangedFoundationsQuery, ClickedClearFoundationsQuery, foundationsQueryId } from "../app";
import type { Message } from "../app";
import { normalizeQuery, searchMap } from "./map";
import type { SearchMatch } from "./map";

const visibleResults = 6;
const kindLabels = { Module: "Module", Breadth: "Breadth", Route: "Project route" } satisfies Record<SearchMatch["kind"], string>;

export function searchView(query: string, h: HtmlBuilder<Message>) {
  const matches = searchMap(query);
  const searching = String.isNonEmpty(normalizeQuery(query));
  return h.search.class("fm-search").children(
    h.label.attr("for", foundationsQueryId).children("Find a concept"),
    h.input.attr("id", foundationsQueryId).ref(Html.ref(foundationsQueryId, "input")).attr("type", "search")
      .value(query).attr("autocomplete", "off").attr("spellcheck", "false").attr("aria-describedby", "fm-search-hint")
      .on("input", ({ value }) => ChangedFoundationsQuery({ value })),
    h.p.attr("id", "fm-search-hint").class("fm-search-hint").children("Searches module questions, topics, experiments, breadth areas, and project routes. Try TLS, invariant, or cache."),
    h.p.attr("role", "status").class("fm-search-status").children(searching ? statusText(matches, query) : ""),
    searching ? resultsView(matches, h) : null,
  );
}

function statusText(matches: ReadonlyArray<SearchMatch>, query: string): string {
  const count = matches.length;
  return `${count} ${count === 1 ? "match" : "matches"} for “${query.trim()}”`;
}

function resultsView(matches: ReadonlyArray<SearchMatch>, h: HtmlBuilder<Message>) {
  return Array.match(matches, {
    onEmpty: () => h.div.class("fm-search-empty").children(
      h.p.children("Nothing on the map mentions that. The map is a study design, not a full index of computer science."),
      h.button.attr("type", "button").class("fm-button").on("click", ClickedClearFoundationsQuery()).children("Clear search"),
    ),
    onNonEmpty: (found) => h.div.children(
      h.ul.class("fm-results").children(found.slice(0, visibleResults).map((match) => h.li.key(`${match.kind}-${match.id}`).children(
        h.a.attr("href", match.href).children(match.label),
        h.span.class("fm-result-kind").children(kindLabels[match.kind]),
        h.p.children(match.snippet),
      ))),
      found.length > visibleResults
        ? h.p.class("fm-search-more").children(`Showing ${visibleResults} of ${found.length}. Matching modules and breadth areas are marked on the map.`)
        : null,
    ),
  });
}
