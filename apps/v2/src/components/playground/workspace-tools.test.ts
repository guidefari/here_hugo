import { it } from "@effect/vitest";
import { Effect, Option } from "effect";
import { Component, Router } from "effect/ui";
import { ToggleGroup } from "effect/ui/kit";
import { Story } from "effect/ui/testing";
import { HtmlLocator as L, HtmlScene } from "effect/ui/html/testing";
import { expect } from "vitest";
import { WorkspaceRoute } from "./workspace-route";
import { RecordAction } from "./workspace-commands";
import {
  FocusFiles,
  FocusSearch,
  OpenSource,
  WorkspaceMessage,
  WorkspaceToolsNoDeps,
} from "./workspace-tools";

const props = {
  route: Option.getOrThrow(WorkspaceRoute.parse("/play/?snapshot=example")),
  snapshot: "example",
  entry: "src/index.ts",
  files: { "src/index.ts": "hello", "src/other.ts": "another hello" },
};

it.effect("search writes URL state without making a history entry", () =>
  Effect.gen(function* () {
    const scene = yield* HtmlScene.make(WorkspaceToolsNoDeps, props);
    scene
      .expect(L.role("searchbox", { name: "Search all files" }))
      .toBeAbsent()
      .childEmit(ToggleGroup, { _tag: "Toggled", value: ["search"] })
      .expectExact(FocusSearch)
      .resolve(FocusSearch, Component.noop)
      .type(L.role("searchbox", { name: "Search all files" }), "hello")
      .expectExact(Router.PatchSearch);
    scene.resolve(Router.PatchSearch, "navigated");
  }),
);

it.effect("search matches open the precise file and position", () =>
  Effect.gen(function* () {
    const route = Option.getOrThrow(WorkspaceRoute.parse("/play/?snapshot=example&q=hello"));
    const scene = yield* HtmlScene.make(WorkspaceToolsNoDeps, { ...props, route });
    scene
      .expect(L.role("button", { name: "src/other.ts:1:9" }))
      .toExist()
      .click(L.role("button", { name: "src/other.ts:1:9" }))
      .expectExact(Router.PatchSearch, RecordAction.make({ action: "search.result" }))
      .resolve(Router.PatchSearch, "navigated")
      .resolve(RecordAction, Component.noop);
  }),
);

it.effect("reports invalid regexes instead of crashing the workspace", () =>
  Effect.gen(function* () {
    const route = Option.getOrThrow(WorkspaceRoute.parse("/play/?snapshot=example&q=%5B&regex=1"));
    const scene = yield* HtmlScene.make(WorkspaceToolsNoDeps, { ...props, route });
    scene.expect(L.role("alert")).toHaveText("Invalid regular expression.");
  }),
);

it.effect("Cmd/Ctrl-Shift-F works while typing and leaves other keys alone", () =>
  Effect.gen(function* () {
    const scene = yield* HtmlScene.make(WorkspaceToolsNoDeps, props);
    scene
      .fireDocument("keydown", { key: "F", ctrl: true, shift: true, editable: true })
      .expectDefaultPrevented()
      .expectExact(FocusSearch)
      .resolve(FocusSearch, Component.noop);
    scene.fireDocument("keydown", { key: "F", meta: true, shift: true, editable: true })
      .expectDefaultPrevented().expectExact(FocusSearch).resolve(FocusSearch, Component.noop);
  }),
);

it.effect("definition/file jumps push history while cursor movement replaces it", () =>
  Effect.gen(function* () {
    const story = yield* Story.make(WorkspaceToolsNoDeps, props);
    const location = { path: "src/other.ts", line: 1, column: 9 };
    story.send(WorkspaceMessage.OpenedEditor({ location })).expectExact(Router.PatchSearch);
    expect(story.pending[0]?.command.args).toMatchObject({
      history: "push",
      patch: { file: location.path, line: 1, column: 9 },
    });
    story
      .resolve(Router.PatchSearch, "navigated")
      .send(WorkspaceMessage.MovedCursor({ location: { path: "src/index.ts", line: 2, column: 3 } }))
      .expectExact(Router.PatchSearch);
    expect(story.pending[0]?.command.args).toMatchObject({ history: "replace" });
    story.resolve(Router.PatchSearch, "navigated");
  }),
);

it.effect("a late cursor event from another file never rewrites the current URL", () =>
  Effect.gen(function* () {
    const story = yield* Story.make(WorkspaceToolsNoDeps, props);
    story.send(
      WorkspaceMessage.MovedCursor({ location: { path: "src/other.ts", line: 4, column: 1 } }),
    );
    expect(story.pending).toHaveLength(0);
  }),
);

it.effect("native history restoration reopens the URL location without pushing it again", () =>
  Effect.gen(function* () {
    const story = yield* Story.make(WorkspaceToolsNoDeps, props);
    const route = Option.getOrThrow(
      WorkspaceRoute.parse("/play/?snapshot=example&file=src%2Fother.ts&line=1&column=9"),
    );
    story
      .send(WorkspaceMessage.ChangedRoute({ route }))
      .expectExact(OpenSource)
      .resolve(
        OpenSource,
        WorkspaceMessage.FinishedOpen({ location: { path: "src/other.ts", line: 1, column: 9 } }),
      )
      .send(
        WorkspaceMessage.OpenedEditor({ location: { path: "src/other.ts", line: 1, column: 9 } }),
      );
    expect(story.pending).toHaveLength(0);
  }),
);

it.effect("groups results by file with counts", () =>
  Effect.gen(function* () {
    const route = Option.getOrThrow(WorkspaceRoute.parse("/play/?snapshot=example&q=hello"));
    const scene = yield* HtmlScene.make(WorkspaceToolsNoDeps, { ...props, route });
    scene.expect(L.role("status")).toHaveText("2 results in 2 files");
    scene.expect(L.role("button", { name: "src/other.ts:1:9" })).toExist();
  }),
);

it.effect("Cmd/Ctrl-P switches to the explorer and opens Pierre's file filter", () =>
  Effect.gen(function* () {
    const route = Option.getOrThrow(WorkspaceRoute.parse("/play/?snapshot=example&q=hello"));
    const scene = yield* HtmlScene.make(WorkspaceToolsNoDeps, { ...props, route });
    scene
      .expect(L.role("searchbox", { name: "Search all files" }))
      .toExist()
      .fireDocument("keydown", { key: "p", ctrl: true, editable: true })
      .expectDefaultPrevented()
      .expectExact(FocusFiles)
      .resolve(FocusFiles, Component.noop)
      .expect(L.role("searchbox", { name: "Search all files" }))
      .toBeAbsent();
  }),
);
