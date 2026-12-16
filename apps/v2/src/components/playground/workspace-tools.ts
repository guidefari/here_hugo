import { Effect, Exit, Schema, Stream } from "effect";
import { Command, Component, Router, Subscription, UiSchema } from "effect/ui";
import { Html, HtmlSubscription } from "effect/ui/html";
import { searchFiles } from "./project-search";
import { startPlaygroundOperation } from "./telemetry";
import { FocusEditor, FocusFiles, FocusSearch, RecordAction } from "./workspace-commands";
import { workspaceToolsView } from "./workspace-tools-view";
import { SourcePosition, WorkspaceRoute, routePosition, samePosition } from "./workspace-route";
import { WorkspaceSession } from "./workspace-session";

export { FocusEditor, FocusFiles, FocusSearch } from "./workspace-commands";

const Files = Schema.Record(Schema.String, Schema.String);
export const SidebarPanel = Schema.Literals(["files", "search"]);
const searchSettleMs = 800;

export const WorkspaceMessage = UiSchema.TaggedEnum({
  Started: {},
  ChangedRoute: { route: WorkspaceRoute },
  ChangedFiles: { files: Files },
  OpenedEditor: { location: SourcePosition },
  MovedCursor: { location: SourcePosition },
  SelectedPanel: { panel: SidebarPanel },
  UpdatedQuery: { query: Schema.String },
  ToggledCase: {},
  ToggledRegex: {},
  ClickedMatch: { location: SourcePosition },
  RequestedSearch: {},
  RequestedFiles: {},
  ClickedBack: {},
  ClickedForward: {},
  FinishedOpen: { location: SourcePosition },
  FailedOpen: { message: Schema.String },
});

export class OpenSource extends Command.Service<OpenSource>()("playground/OpenSource", {
  args: SourcePosition.fields,
  success: WorkspaceMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      WorkspaceSession,
      (session) => (location) =>
        Effect.acquireUseRelease(
          Effect.sync(() => startPlaygroundOperation("navigate")),
          () => session.open(location),
          (observation, exit) =>
            Effect.sync(() =>
              observation.finish(
                Exit.isSuccess(exit)
                  ? "success"
                  : Exit.hasInterrupts(exit)
                    ? "cancelled"
                    : "unavailable",
              ),
            ),
        ).pipe(
          Effect.match({
            onSuccess: (location) => WorkspaceMessage.FinishedOpen({ location }),
            onFailure: ({ message }) => WorkspaceMessage.FailedOpen({ message }),
          }),
        ),
    ),
  );
}

const measureSearch = (
  files: Record<string, string>,
  options: { readonly query: string; readonly caseSensitive: boolean; readonly regex: boolean },
) =>
  Effect.sync(() => {
    const observation = startPlaygroundOperation("search");
    const result = searchFiles(files, options);
    const searchMode = options.regex ? "regex" : "literal";
    if (result.status === "invalid") {
      return observation.finish("invalid", { searchMode });
    }
    observation.finish("success", {
      searchMode,
      matches: result.matches.length,
      files: new Set(result.matches.map((match) => match.path)).size,
    });
  });

export const WorkspaceToolsNoDeps = Html.component({
  name: "WorkspaceTools",
  props: Schema.Struct({
    route: WorkspaceRoute,
    files: Files,
    entry: Schema.String,
    snapshot: Schema.String,
  }),
  model: Schema.Struct({
    route: WorkspaceRoute,
    files: Files,
    panel: SidebarPanel,
    error: Schema.NullOr(Schema.String),
  }),
  message: WorkspaceMessage,
}).make({
  init: ($) => ({
    route: $.props.route,
    files: $.props.files,
    panel: $.props.route.search.q ? "search" : "files",
    error: null,
  }),
  update: {
    Started: ($) => $.run(OpenSource.make(routePosition($.model.route, $.props.entry))),
    ChangedRoute: ($, { route }) => {
      if (route.search.snapshot !== $.props.snapshot) {
        return $.run(Router.Load.make({ href: WorkspaceRoute.print(route) }).pipe(Command.asNoop));
      }
      const next = routePosition(route, $.props.entry);
      const changed = !samePosition(next, routePosition($.model.route, $.props.entry));
      const update = $.evolve({ route, error: null });
      return changed ? update.run(OpenSource.make(next)) : update;
    },
    ChangedFiles: ($, { files }) => $.evolve({ files }),
    OpenedEditor: ($, { location }) => {
      if (samePosition(location, routePosition($.model.route, $.props.entry))) {
        return $.model;
      }
      return $.run(
        Router.patchSearch(
          WorkspaceRoute,
          $.model.route,
          {
            file: location.path,
            line: location.line,
            column: location.column,
          },
          { history: "push" },
        ).pipe(Command.asNoop),
      );
    },
    MovedCursor: ($, { location }) => {
      const current = routePosition($.model.route, $.props.entry);
      if (location.path !== current.path || samePosition(location, current)) {
        return $.model;
      }
      return $.run(
        Router.patchSearch(WorkspaceRoute, $.model.route, {
          file: location.path,
          line: location.line,
          column: location.column,
        }).pipe(Command.asNoop),
      );
    },
    SelectedPanel: ($, { panel }) => {
      if (panel === $.model.panel) {
        return $.model;
      }
      const update = $.evolve({ panel });
      return panel === "search" ? update.run(FocusSearch.make({})) : update;
    },
    UpdatedQuery: ($, { query }) =>
      $.run(
        Router.patchSearch(WorkspaceRoute, $.model.route, { q: query || undefined }).pipe(
          Command.asNoop,
        ),
      ),
    ToggledCase: ($) =>
      $.run(
        Router.patchSearch(WorkspaceRoute, $.model.route, {
          matchCase: $.model.route.search.matchCase ? undefined : "1",
        }).pipe(Command.asNoop),
      ),
    ToggledRegex: ($) =>
      $.run(
        Router.patchSearch(WorkspaceRoute, $.model.route, {
          regex: $.model.route.search.regex ? undefined : "1",
        }).pipe(Command.asNoop),
      ),
    ClickedMatch: ($, { location }) => {
      const record = RecordAction.make({ action: "search.result" });
      if (samePosition(location, routePosition($.model.route, $.props.entry))) {
        return $.run(FocusEditor.make({}), record);
      }
      return $.run(
        Router.patchSearch(
          WorkspaceRoute,
          $.model.route,
          { file: location.path, line: location.line, column: location.column },
          { history: "push" },
        ).pipe(Command.asNoop),
        record,
      );
    },
    RequestedSearch: ($) => $.evolve({ panel: "search" }).run(FocusSearch.make({})),
    RequestedFiles: ($) => $.evolve({ panel: "files" }).run(FocusFiles.make({})),
    ClickedBack: ($) => $.run(Router.Back.make({}).pipe(Command.asNoop)),
    ClickedForward: ($) => $.run(Router.Forward.make({}).pipe(Command.asNoop)),
    FinishedOpen: ($, { location }) => {
      const update = $.evolve({ error: null });
      if (samePosition(location, routePosition($.model.route, $.props.entry))) {
        return update;
      }
      return update.run(
        Router.patchSearch(WorkspaceRoute, $.model.route, {
          file: location.path,
          line: location.line,
          column: location.column,
        }).pipe(Command.asNoop),
      );
    },
    FailedOpen: ($, { message }) => $.evolve({ error: message }),
  },
  view: (h, model) =>
    workspaceToolsView(
      h,
      {
        panel: model.panel,
        files: model.files,
        query: model.route.search.q ?? "",
        caseSensitive: model.route.search.matchCase === "1",
        regex: model.route.search.regex === "1",
        current: routePosition(model.route, ""),
        error: model.error,
      },
      {
        panel: (panel) => WorkspaceMessage.SelectedPanel({ panel }),
        query: (query) => WorkspaceMessage.UpdatedQuery({ query }),
        matchCase: WorkspaceMessage.ToggledCase(),
        regex: WorkspaceMessage.ToggledRegex(),
        match: (location) => WorkspaceMessage.ClickedMatch({ location }),
      },
    ),
  subscriptions: ({ props, model }) => {
    const query = model.route.search.q ?? "";
    const options = {
      query,
      caseSensitive: model.route.search.matchCase === "1",
      regex: model.route.search.regex === "1",
    };
    return [
      Router.subscription(WorkspaceRoute, model.route, (route) =>
        WorkspaceMessage.ChangedRoute({ route }),
      ),
      Subscription.make("workspace-events", props.snapshot, () =>
        Stream.unwrap(
          Effect.map(WorkspaceSession, (session) =>
            Stream.concat(Stream.succeed(WorkspaceMessage.Started()), session.signals),
          ),
        ),
      ),
      query.length > 0 &&
        Subscription.make("search-telemetry", [query, options.caseSensitive, options.regex], () =>
          Stream.fromEffect(
            Effect.sleep(searchSettleMs).pipe(Effect.andThen(measureSearch(model.files, options))),
          ).pipe(Stream.drain),
        ),
      HtmlSubscription.onDocument(
        "keydown",
        ({ key, ctrl, meta, shift, alt }) => {
          const mod = ctrl || meta;
          const lower = key.toLowerCase();
          if (mod && shift && lower === "f") {
            return WorkspaceMessage.RequestedSearch();
          }
          if (mod && shift && lower === "e") {
            return WorkspaceMessage.RequestedFiles();
          }
          if (mod && !shift && !alt && lower === "p") {
            return WorkspaceMessage.RequestedFiles();
          }
          if (alt && key === "ArrowLeft") {
            return WorkspaceMessage.ClickedBack();
          }
          if (alt && key === "ArrowRight") {
            return WorkspaceMessage.ClickedForward();
          }
          return undefined;
        },
        { preventDefault: true, capture: true },
      ),
    ];
  },
});

export const WorkspaceTools = WorkspaceToolsNoDeps.pipe(
  Component.provide(OpenSource.layer),
  Component.provide(FocusSearch.layer),
  Component.provide(FocusFiles.layer),
  Component.provide(FocusEditor.layer),
  Component.provide(RecordAction.layer),
);
