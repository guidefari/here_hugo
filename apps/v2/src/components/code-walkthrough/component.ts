import { Effect, Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { codeView } from "./code-view";
import { controlsView } from "./controls-view";
import { notesView } from "./notes-view";
import { Walkthrough } from "./schema";

const Message = UiSchema.TaggedEnum({
  ClickedNext: {},
  ClickedPrevious: {},
  SelectedStep: { index: Schema.Int },
  ClickedCopy: {},
  CopiedCode: {},
  FailedCopy: {},
  ToggledFocus: {},
  ExitedFocus: {},
});

export class CopyCode extends Command.Service<CopyCode>()("walkthrough/CopyCode", {
  args: { code: Schema.String },
  success: Message,
}) {
  static readonly layer = this.toLayer(
    Effect.succeed(({ code }) =>
      Effect.tryPromise(() => navigator.clipboard.writeText(code)).pipe(
        Effect.match({
          onSuccess: () => Message.CopiedCode(),
          onFailure: () => Message.FailedCopy(),
        }),
      ),
    ),
  );
}

export const CodeWalkthroughNoDeps = Html.component({
  name: "CodeWalkthrough",
  props: Walkthrough,
  model: Schema.Struct({
    index: Schema.Int,
    copy: Schema.Literals(["Idle", "Copied", "Failed"]),
    expanded: Schema.Boolean,
  }),
  message: Message,
}).make({
  init: () => ({ index: 0, copy: "Idle", expanded: false }),
  update: {
    ClickedNext: ($) =>
      $.evolve({
        index: Math.min($.model.index + 1, $.props.frames.length - 1),
        copy: "Idle",
      }),
    ClickedPrevious: ($) => $.evolve({ index: Math.max($.model.index - 1, 0), copy: "Idle" }),
    SelectedStep: ($, { index }) =>
      $.evolve({
        index: Math.max(0, Math.min(index, $.props.frames.length - 1)),
        copy: "Idle",
      }),
    ClickedCopy: ($) =>
      $.run(
        CopyCode.make({
          code: ($.props.frames[$.model.index] ?? $.props.frames[0]).code,
        }),
      ),
    CopiedCode: ($) => $.evolve({ copy: "Copied" }),
    FailedCopy: ($) => $.evolve({ copy: "Failed" }),
    ToggledFocus: ($) => $.evolve({ expanded: !$.model.expanded }),
    ExitedFocus: ($) => $.evolve({ expanded: false }),
  },
  view: (h, model) => {
    const props = h.props;
    const frame = props.frames[model.index] ?? props.frames[0];
    const finalIndex = props.frames.length - 1;
    return h.section
      .class(model.expanded ? "code-walkthrough is-expanded" : "code-walkthrough")
      .attr("aria-label", props.title)
      .on(
        "keydown",
        ({ key, alt, ctrl, meta, editable }) => {
          if (alt || ctrl || meta || editable) {
            return undefined;
          }
          if (key === "ArrowRight") {
            return Message.ClickedNext();
          }
          if (key === "ArrowLeft") {
            return Message.ClickedPrevious();
          }
          if (key === "Escape" && model.expanded) {
            return Message.ExitedFocus();
          }
          return undefined;
        },
        { preventDefault: true },
      )
      .children(
        h.div.class("walkthrough-notes").children(
          h.header.class("walkthrough-header").children(
            h.div.children(
              h.span.class("walkthrough-eyebrow").children("Walkthrough"),
              h.h2.children(props.title),
            ),
            h.button
              .class("walkthrough-focus-toggle")
              .attr("type", "button")
              .attr("aria-pressed", model.expanded ? "true" : "false")
              .on("click", Message.ToggledFocus())
              .children(model.expanded ? "Exit focus" : "Focus view"),
          ),
          notesView(h, frame, model.index, props.frames.length),
          controlsView(h, props.frames, model.index, {
            previous: Message.ClickedPrevious(),
            next: Message.ClickedNext(),
            last: Message.SelectedStep({ index: finalIndex }),
            select: (index) => Message.SelectedStep({ index }),
          }),
        ),
        h.div.class("walkthrough-code-pane").children(
          h.div.class("walkthrough-toolbar").children(
            h.span.class("walkthrough-filename").children(frame.filename),
            h.span
              .class("walkthrough-copy-status")
              .attr("role", "status")
              .children(
                model.copy === "Copied" ? "Copied" : "",
                model.copy === "Failed" ? "Clipboard unavailable, select the code instead" : "",
              ),
            h.button
              .attr("type", "button")
              .on("click", Message.ClickedCopy())
              .children("Copy code"),
          ),
          codeView(h, props, frame),
        ),
      );
  },
});

export const CodeWalkthrough = CodeWalkthroughNoDeps.pipe(Component.provide(CopyCode.layer));
