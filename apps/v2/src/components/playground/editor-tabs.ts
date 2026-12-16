import { Effect, Schema, Stream } from "effect";
import { Command, Component, Router, Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { changedFiles } from "./edits";
import { closeTab, openTab, tabLabels } from "./tab-state";
import { FocusEditor, OpenFile, RecordAction } from "./workspace-commands";
import { WorkspaceSession } from "./workspace-session";

const Files = Schema.Record(Schema.String, Schema.String);

export const EditorTabsMessage = UiSchema.TaggedEnum({
  Navigated: { path: Schema.String },
  ChangedFiles: { files: Files },
  ClickedTab: { path: Schema.String },
  ClosedTab: { path: Schema.String },
  ClickedBack: {},
  ClickedForward: {},
});

const isDependency = (path: string) => path.startsWith("node_modules/");

function icon<Msg>(h: Html.H<Msg>, d: string) {
  return h.svg
    .class("playground-icon")
    .attrs({ viewBox: "0 0 16 16", "aria-hidden": "true" })
    .children(h.path.attr("d", d));
}

export const EditorTabsNoDeps = Html.component({
  name: "EditorTabs",
  props: Schema.Struct({ original: Files, files: Files, snapshot: Schema.String }),
  model: Schema.Struct({
    paths: Schema.Array(Schema.String),
    active: Schema.NullOr(Schema.String),
    modified: Schema.Array(Schema.String),
  }),
  message: EditorTabsMessage,
}).make({
  init: ($) => ({
    paths: [],
    active: null,
    modified: Object.keys(changedFiles($.props.original, $.props.files)),
  }),
  update: {
    Navigated: ($, { path }) => {
      const next = openTab($.model, path);
      const update = $.evolve({ paths: next.paths, active: next.active });
      return $.model.paths.length > 0 && !$.model.paths.includes(path)
        ? update.run(RecordAction.make({ action: "tab.open" }))
        : update;
    },
    ChangedFiles: ($, { files }) =>
      $.evolve({ modified: Object.keys(changedFiles($.props.original, files)) }),
    ClickedTab: ($, { path }) =>
      path === $.model.active ? $.run(FocusEditor.make({})) : $.run(OpenFile.make({ path })),
    ClosedTab: ($, { path }) => {
      const next = closeTab($.model, path);
      if (next === $.model || next.paths.length === $.model.paths.length) {
        return $.model;
      }
      const update = $.evolve({ paths: next.paths, active: next.active }).run(
        RecordAction.make({ action: "tab.close" }),
      );
      return next.active !== $.model.active && next.active !== null
        ? update.run(OpenFile.make({ path: next.active }))
        : update;
    },
    ClickedBack: ($) => $.run(Router.Back.make({}).pipe(Command.asNoop)),
    ClickedForward: ($) => $.run(Router.Forward.make({}).pipe(Command.asNoop)),
  },
  view: (h, model) => {
    const modified = new Set(model.modified);
    const labels = tabLabels(model.paths);
    const closable = model.paths.length > 1;
    return h.div.class("playground-tabbar").children(
      h.div
        .class("playground-history")
        .attr("role", "group")
        .attr("aria-label", "Code navigation")
        .children(
          h.button
            .class("playground-icon-button")
            .attrs({ type: "button", "aria-label": "Go back", title: "Go back (Alt+←)" })
            .on("click", EditorTabsMessage.ClickedBack())
            .children(icon(h, "M10 3.5 5.5 8l4.5 4.5")),
          h.button
            .class("playground-icon-button")
            .attrs({ type: "button", "aria-label": "Go forward", title: "Go forward (Alt+→)" })
            .on("click", EditorTabsMessage.ClickedForward())
            .children(icon(h, "M6 3.5 10.5 8 6 12.5")),
        ),
      h.ul
        .class("playground-tabs")
        .attr("aria-label", "Open files")
        .children(
          model.paths.map((path) => {
            const label = labels.get(path) ?? { name: path, hint: null };
            const active = path === model.active;
            const edited = modified.has(path);
            const readOnly = isDependency(path);
            return h.li
              .key(path)
              .class("playground-tab")
              .attrs({
                "data-path": path,
                "data-active": active ? "" : undefined,
                "data-modified": edited ? "" : undefined,
                "data-readonly": readOnly ? "" : undefined,
              })
              .on("mouseup", ({ button }) =>
                button === 1 && closable ? EditorTabsMessage.ClosedTab({ path }) : undefined,
              )
              .children(
                h.button
                  .class("playground-tab-open")
                  .attrs({
                    type: "button",
                    title: readOnly ? `${path} (read-only)` : path,
                    "aria-current": active ? "true" : undefined,
                    "aria-label": `${path}${edited ? ", edited" : ""}${readOnly ? ", read-only" : ""}`,
                  })
                  .on("click", EditorTabsMessage.ClickedTab({ path }))
                  .children(
                    h.span.class("playground-tab-name").children(label.name),
                    label.hint && h.span.class("playground-tab-hint").children(label.hint),
                  ),
                closable
                  ? h.button
                      .class("playground-tab-close")
                      .attrs({ type: "button", "aria-label": `Close ${path}`, title: "Close" })
                      .on("click", EditorTabsMessage.ClosedTab({ path }))
                      .children(
                        icon(h, "m4.5 4.5 7 7m0-7-7 7"),
                        edited && h.span.class("playground-tab-dot").attr("aria-hidden", "true"),
                      )
                  : edited && h.span.class("playground-tab-dot").attr("aria-hidden", "true"),
              );
          }),
        ),
    );
  },
  subscriptions: ({ props }) => [
    Subscription.make("tab-events", props.snapshot, () =>
      Stream.unwrap(Effect.map(WorkspaceSession, (session) => session.tabSignals)).pipe(
        Stream.map((signal) =>
          signal._tag === "Navigated"
            ? EditorTabsMessage.Navigated({ path: signal.path })
            : EditorTabsMessage.ChangedFiles({ files: signal.files }),
        ),
      ),
    ),
  ],
});

export const EditorTabs = EditorTabsNoDeps.pipe(
  Component.provide(OpenFile.layer),
  Component.provide(FocusEditor.layer),
  Component.provide(RecordAction.layer),
);
