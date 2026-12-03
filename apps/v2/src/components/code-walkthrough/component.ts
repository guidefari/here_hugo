import { Effect, Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { codeView } from "./code-view";
import { Walkthrough } from "./schema";

const Message = UiSchema.TaggedEnum({
  ClickedNext: {},
  ClickedPrevious: {},
  SelectedStep: { index: Schema.Int },
  ClickedCopy: {},
  CopiedCode: {},
  FailedCopy: {},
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
  }),
  message: Message,
}).make({
  init: () => ({ index: 0, copy: "Idle" }),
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
  },
  view: (h, model) => {
    const props = h.props;
    const frame = props.frames[model.index] ?? props.frames[0];
    const finalIndex = props.frames.length - 1;
    return h.section
      .class("code-walkthrough")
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
          return undefined;
        },
        { preventDefault: true },
      )
      .children(
        h.header
          .class("walkthrough-header")
          .children(
            h.span.class("walkthrough-eyebrow").children("BUILD IT UP"),
            h.h2.children(props.title),
            h.p.children("Step through the code. Watch what changes, and what it buys us."),
          ),
        h.div
          .class("walkthrough-toolbar")
          .children(
            h.span.class("walkthrough-filename").children(frame.filename),
            h.button
              .attr("type", "button")
              .on("click", Message.ClickedCopy())
              .children("Copy code"),
          ),
        codeView(h, props, frame),
        h.div
          .class("walkthrough-caption")
          .attr("aria-live", "polite")
          .attr("aria-atomic", "true")
          .children(
            h.p
              .class("walkthrough-step-count")
              .children(`Step ${model.index + 1} of ${props.frames.length}`),
            h.h3.children(frame.title),
            h.p.children(frame.explanation),
            h.div
              .class("walkthrough-contract")
              .children(h.span.children("TYPE CONTRACT"), h.code.children(frame.contract)),
            h.p
              .class("walkthrough-implication")
              .children(h.strong.children("So what? "), frame.implication),
          ),
        h.nav
          .class("walkthrough-controls")
          .attr("aria-label", "Walkthrough steps")
          .children(
            h.button
              .attr("type", "button")
              .attr("disabled", model.index === 0 ? "" : undefined)
              .on("click", Message.ClickedPrevious())
              .children("← Previous"),
            h.ol.class("walkthrough-dots").children(
              props.frames.map((entry, index) =>
                h.li.key(entry.title).children(
                  h.button
                    .attr("type", "button")
                    .attr("aria-label", `Step ${index + 1}: ${entry.title}`)
                    .attr("aria-current", index === model.index ? "step" : "false")
                    .on("click", Message.SelectedStep({ index }))
                    .children(`${index + 1}`),
                ),
              ),
            ),
            h.button
              .attr("type", "button")
              .attr("disabled", model.index === finalIndex ? "" : undefined)
              .on("click", Message.ClickedNext())
              .children("Next →"),
          ),
        h.div.class("walkthrough-footer").children(
          h.span.children("← → while focused inside"),
          h.button
            .attr("type", "button")
            .on("click", Message.SelectedStep({ index: finalIndex }))
            .children("Show complete example"),
        ),
        h.p
          .class("walkthrough-copy-status")
          .attr("role", "status")
          .children(
            model.copy === "Copied" ? "Code copied." : "",
            model.copy === "Failed" ? "Clipboard unavailable. Select the code to copy it." : "",
          ),
      );
  },
});

export const CodeWalkthrough = CodeWalkthroughNoDeps.pipe(Component.provide(CopyCode.layer));
