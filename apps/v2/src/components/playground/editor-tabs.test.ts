import { it } from "@effect/vitest";
import { Effect } from "effect";
import { Component } from "effect/ui";
import { Story } from "effect/ui/testing";
import { expect } from "vitest";
import { EditorTabsMessage, EditorTabsNoDeps } from "./editor-tabs";
import { FocusEditor, OpenFile, RecordAction } from "./workspace-commands";

const original = { "src/index.ts": "a", "src/other.ts": "b" };
const props = { original, files: original, snapshot: "example" };

it.effect("navigation opens tabs and records only tabs the user adds", () =>
  Effect.gen(function* () {
    const story = yield* Story.make(EditorTabsNoDeps, props);
    story.send(EditorTabsMessage.Navigated({ path: "src/index.ts" }));
    expect(story.pending).toHaveLength(0);
    story
      .send(EditorTabsMessage.Navigated({ path: "src/other.ts" }))
      .expectExact(RecordAction.make({ action: "tab.open" }))
      .resolve(RecordAction, Component.noop);
    expect(story.model).toMatchObject({ paths: ["src/index.ts", "src/other.ts"], active: "src/other.ts" });
  }),
);

it.effect("clicking a tab opens it, and the active tab refocuses the editor", () =>
  Effect.gen(function* () {
    const story = yield* Story.make(EditorTabsNoDeps, props);
    story
      .send(EditorTabsMessage.Navigated({ path: "src/index.ts" }))
      .send(EditorTabsMessage.Navigated({ path: "src/other.ts" }))
      .resolve(RecordAction, Component.noop)
      .send(EditorTabsMessage.ClickedTab({ path: "src/index.ts" }))
      .expectExact(OpenFile.make({ path: "src/index.ts" }))
      .resolve(OpenFile, Component.noop)
      .send(EditorTabsMessage.ClickedTab({ path: "src/other.ts" }))
      .expectExact(FocusEditor)
      .resolve(FocusEditor, Component.noop);
  }),
);

it.effect("closing the active tab opens its neighbour", () =>
  Effect.gen(function* () {
    const story = yield* Story.make(EditorTabsNoDeps, props);
    story
      .send(EditorTabsMessage.Navigated({ path: "src/index.ts" }))
      .send(EditorTabsMessage.Navigated({ path: "src/other.ts" }))
      .resolve(RecordAction, Component.noop)
      .send(EditorTabsMessage.ClosedTab({ path: "src/other.ts" }))
      .expectExact(
        RecordAction.make({ action: "tab.close" }),
        OpenFile.make({ path: "src/index.ts" }),
      )
      .resolve(RecordAction, Component.noop)
      .resolve(OpenFile, Component.noop);
    expect(story.model).toMatchObject({ paths: ["src/index.ts"], active: "src/index.ts" });
  }),
);

it.effect("tracks edited files against the original snapshot", () =>
  Effect.gen(function* () {
    const story = yield* Story.make(EditorTabsNoDeps, props);
    story
      .send(EditorTabsMessage.ChangedFiles({ files: { ...original, "src/index.ts": "changed" } }));
    expect(story.model.modified).toEqual(["src/index.ts"]);
    story.send(EditorTabsMessage.ChangedFiles({ files: original }));
    expect(story.model.modified).toEqual([]);
  }),
);
