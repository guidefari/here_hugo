import type { Html } from "effect/ui/html";
import { ToggleGroup } from "effect/ui/kit";
import type { Files } from "./edits";
import type { SourceLocation } from "./editor-contract";
import { searchFiles } from "./project-search";
import type { SearchMatch } from "./project-search";

type Panel = "files" | "search";

interface ToolsViewState {
  readonly panel: Panel;
  readonly files: Files;
  readonly query: string;
  readonly caseSensitive: boolean;
  readonly regex: boolean;
  readonly current: SourceLocation | null;
  readonly error: string | null;
}

interface ToolsMessages<Msg> {
  readonly panel: (panel: Panel) => Msg;
  readonly query: (query: string) => Msg;
  readonly matchCase: Msg;
  readonly regex: Msg;
  readonly match: (location: SourceLocation) => Msg;
}

const panels: ReadonlyArray<{ readonly value: Panel; readonly label: string }> = [
  { value: "files", label: "Explorer" },
  { value: "search", label: "Search" },
];

export function groupMatches(
  matches: ReadonlyArray<SearchMatch>,
): ReadonlyArray<{ readonly path: string; readonly matches: ReadonlyArray<SearchMatch> }> {
  const groups = new Map<string, Array<SearchMatch>>();
  for (const match of matches) {
    const group = groups.get(match.path);
    if (group) {
      group.push(match);
    } else {
      groups.set(match.path, [match]);
    }
  }
  return [...groups].map(([path, matches]) => ({ path, matches }));
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function matchLine<Msg>(h: Html.H<Msg>, match: SearchMatch) {
  const start = match.column - 1;
  const lead = match.text.slice(0, start).trimStart();
  const before = lead.length > 12 ? `…${lead.slice(-12)}` : lead;
  return h.code.children(
    before,
    h.mark.children(match.text.slice(start, start + match.length)),
    match.text.slice(start + match.length),
  );
}

function searchPanel<Msg>(h: Html.H<Msg>, state: ToolsViewState, messages: ToolsMessages<Msg>) {
  const result = searchFiles(state.files, state);
  const groups = result.status === "ready" ? groupMatches(result.matches) : [];
  const summary =
    result.status !== "ready" || !state.query
      ? null
      : result.matches.length === 0
        ? "No results"
        : `${plural(result.matches.length, "result")}${result.truncated ? "+" : ""} in ${plural(groups.length, "file")}`;
  return h.div.class("playground-search").children(
    h.div.class("playground-search-field").children(
      h.input
        .attrs({
          id: "playground-project-query",
          type: "search",
          "aria-label": "Search all files",
          placeholder: "Search",
          autocomplete: "off",
          spellcheck: "false",
        })
        .value(state.query)
        .on("input", ({ value }) => messages.query(value)),
      h.button
        .class("playground-search-option")
        .attrs({
          type: "button",
          title: "Match case",
          "aria-label": "Match case",
          "aria-pressed": state.caseSensitive ? "true" : "false",
        })
        .on("click", messages.matchCase)
        .children("Aa"),
      h.button
        .class("playground-search-option")
        .attrs({
          type: "button",
          title: "Use regular expression",
          "aria-label": "Use regular expression",
          "aria-pressed": state.regex ? "true" : "false",
        })
        .on("click", messages.regex)
        .children(".*"),
    ),
    state.error && h.p.class("playground-search-alert").attr("role", "alert").children(state.error),
    result.status === "invalid" &&
      h.p.class("playground-search-alert").attr("role", "alert").children(result.message),
    h.p
      .class("playground-search-summary")
      .attr("role", "status")
      .children(summary ?? "Searches every file, including unsaved edits."),
    groups.length > 0 &&
      h.ul
        .class("playground-search-results")
        .attr("aria-label", "Search results")
        .children(
          groups.map((group) => {
            const parts = group.path.split("/");
            const name = parts.pop() ?? group.path;
            return h.li
              .key(group.path)
              .class("playground-result-group")
              .children(
                h.div
                  .class("playground-result-file")
                  .attr("title", group.path)
                  .children(
                    h.span.class("playground-result-name").children(name),
                    parts.length > 0 &&
                      h.span.class("playground-result-dir").children(parts.join("/")),
                    h.span.class("playground-result-count").children(String(group.matches.length)),
                  ),
                h.ul.children(
                  group.matches.map((match) => {
                    const location = { path: match.path, line: match.line, column: match.column };
                    const current =
                      state.current !== null &&
                      state.current.path === match.path &&
                      state.current.line === match.line &&
                      state.current.column === match.column;
                    return h.li.key(`${match.line}:${match.column}`).children(
                      h.button
                        .class("playground-result")
                        .attrs({
                          type: "button",
                          "aria-label": `${match.path}:${match.line}:${match.column}`,
                          "aria-description": match.text.trim(),
                          "aria-current": current ? "true" : undefined,
                        })
                        .on("click", messages.match(location))
                        .children(
                          h.span.class("playground-result-line").children(String(match.line)),
                          matchLine(h, match),
                        ),
                    );
                  }),
                ),
              );
          }),
        ),
  );
}

export function workspaceToolsView<Msg>(
  h: Html.H<Msg>,
  state: ToolsViewState,
  messages: ToolsMessages<Msg>,
) {
  return h.div
    .class("playground-sidebar-tools")
    .attr("data-panel", state.panel)
    .children(
      h.div.class("playground-sidebar-head").children(
        ToggleGroup(h, {
          props: { value: [state.panel], items: panels.map(({ value }) => ({ value })) },
          onEmit: ({ value }) =>
            messages.panel(
              value[0] === "search" ? "search" : value[0] === "files" ? "files" : state.panel,
            ),
          view: (group) =>
            group
              .root(h.div.class("playground-panel-switch").attr("aria-label", "Sidebar"))
              .children(
                panels.map(({ value, label }) =>
                  group
                    .item({
                      element: h.button.class("playground-panel-tab").attr("type", "button"),
                      value,
                    })
                    .children(label),
                ),
              ),
        }),
      ),
      state.panel === "search" && searchPanel(h, state, messages),
    );
}
