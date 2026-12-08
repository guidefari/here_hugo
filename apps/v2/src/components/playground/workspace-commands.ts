import { Effect, Schema } from "effect";
import { Command } from "effect/ui";
import { recordPlaygroundAction } from "./telemetry";
import type { PlaygroundAction } from "./telemetry";
import { WorkspaceSession } from "./workspace-session";

const uiActions = [
  "search.open",
  "search.result",
  "tab.open",
  "tab.close",
] as const satisfies ReadonlyArray<PlaygroundAction>;

export const UiAction = Schema.Literals(uiActions);

export class RecordAction extends Command.Service<RecordAction>()("playground/RecordAction", {
  args: { action: UiAction },
}) {
  static readonly layer = this.toLayer(
    Effect.succeed(({ action }) => Effect.sync(() => recordPlaygroundAction(action))),
  );
}

export class OpenFile extends Command.Service<OpenFile>()("playground/OpenFile", {
  args: { path: Schema.String },
}) {
  static readonly layer = this.toLayer(
    Effect.map(WorkspaceSession, (session) => ({ path }) => session.openFile(path)),
  );
}

export class FocusEditor extends Command.Service<FocusEditor>()("playground/FocusEditor", {
  args: {},
}) {
  static readonly layer = this.toLayer(
    Effect.map(WorkspaceSession, (session) => () => session.focusEditor),
  );
}

export class FocusSearch extends Command.Service<FocusSearch>()("playground/FocusSearch", {
  args: {},
}) {
  static readonly layer = this.toLayer(
    Effect.map(WorkspaceSession, (session) => () =>
      session.focusSearch.pipe(
        Effect.tap(() => Effect.sync(() => recordPlaygroundAction("search.open"))),
      ),
    ),
  );
}

export class FocusFiles extends Command.Service<FocusFiles>()("playground/FocusFiles", {
  args: {},
}) {
  static readonly layer = this.toLayer(
    Effect.map(WorkspaceSession, (session) => () => session.focusFiles),
  );
}
