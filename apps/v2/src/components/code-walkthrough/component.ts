import { Effect, Predicate, Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html, HtmlSubscription } from "effect/ui/html";
import { codeView, hoverText, TOOLTIP_ID } from "./code-view";
import { controlsView } from "./controls-view";
import { notesView } from "./notes-view";
import { Walkthrough } from "./schema";
import { clampStep, STEP_EVENT, withStep } from "./url-state";

const Message = UiSchema.TaggedEnum({
  ClickedNext: {},
  ClickedPrevious: {},
  SelectedStep: { index: Schema.Int },
  RestoredStep: { index: Schema.Int },
  ClickedCopy: {},
  CopiedCode: {},
  FailedCopy: {},
  ToggledFocus: {},
  ExitedFocus: {},
  ShowedType: { key: Schema.String },
  HidType: { key: Schema.String },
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

export class SyncStepUrl extends Command.Service<SyncStepUrl>()("walkthrough/SyncStepUrl", {
  args: { index: Schema.Int },
}) {
  static readonly layer = this.toLayer(
    Effect.succeed(({ index }) =>
      Effect.sync(() => {
        const next = withStep(location.href, index);
        if (next !== location.href) {
          history.pushState(history.state, "", next);
        }
      }),
    ),
  );
}

export const PlayerProps = Schema.Struct({
  ...Walkthrough.fields,
  start: Schema.optional(Schema.Int),
});

export const CodeWalkthroughNoDeps = Html.component({
  name: "CodeWalkthrough",
  props: PlayerProps,
  model: Schema.Struct({
    index: Schema.Int,
    copy: Schema.Literals(["Idle", "Copied", "Failed"]),
    expanded: Schema.Boolean,
    hover: Schema.NullOr(Schema.String),
  }),
  message: Message,
}).make({
  init: ($) => ({
    index: clampStep($.props.start ?? 0, $.props.frames.length),
    copy: "Idle",
    expanded: false,
    hover: null,
  }),
  update: {
    ClickedNext: ($) => {
      const index = clampStep($.model.index + 1, $.props.frames.length);
      return $.evolve({ index, copy: "Idle", hover: null }).run(SyncStepUrl.make({ index }));
    },
    ClickedPrevious: ($) => {
      const index = clampStep($.model.index - 1, $.props.frames.length);
      return $.evolve({ index, copy: "Idle", hover: null }).run(SyncStepUrl.make({ index }));
    },
    SelectedStep: ($, { index: requested }) => {
      const index = clampStep(requested, $.props.frames.length);
      return $.evolve({ index, copy: "Idle", hover: null }).run(SyncStepUrl.make({ index }));
    },
    RestoredStep: ($, { index }) =>
      $.evolve({ index: clampStep(index, $.props.frames.length), copy: "Idle", hover: null }),
    ShowedType: ($, { key }) => $.evolve({ hover: key }),
    HidType: ($, { key }) => ($.model.hover === key ? $.evolve({ hover: null }) : $.model),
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
    const typeText = hoverText(frame, model.hover);
    return h.section
      .class(model.expanded ? "code-walkthrough is-expanded" : "code-walkthrough")
      .attr("aria-label", props.title)
      .on(
        "keydown",
        ({ key, alt, ctrl, meta, editable }) => {
          if (alt || ctrl || meta || editable) {
            return undefined;
          }
          if (key === "ArrowRight" || key === "l") {
            return Message.ClickedNext();
          }
          if (key === "ArrowLeft" || key === "h") {
            return Message.ClickedPrevious();
          }
          if (key === "Escape" && model.hover !== null) {
            return Message.HidType({ key: model.hover });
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
          notesView(h, frame, model.index, props.frames.length),
          controlsView(h, props.frames, model.index, {
            previous: Message.ClickedPrevious(),
            next: Message.ClickedNext(),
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
            h.button
              .class("walkthrough-focus-toggle")
              .attr("type", "button")
              .attr("aria-pressed", model.expanded ? "true" : "false")
              .on("click", Message.ToggledFocus())
              .children(model.expanded ? "Exit focus" : "Focus view"),
          ),
          codeView(h, props, frame, {
            active: model.hover,
            show: (key) => Message.ShowedType({ key }),
            hide: (key) => Message.HidType({ key }),
          }),
        ),
        h.div
          .class("walkthrough-tooltip")
          .attr("id", TOOLTIP_ID)
          .attr("role", "tooltip")
          .attr("hidden", typeText === undefined ? "" : undefined)
          .children(h.code.children(typeText ?? "")),
      );
  },
  subscriptions: () => [
    HtmlSubscription.onCustomEvent(STEP_EVENT, ({ detail }) =>
      Predicate.isNumber(detail) && Number.isInteger(detail)
        ? Message.RestoredStep({ index: detail })
        : undefined,
    ),
  ],
});

export const CodeWalkthrough = CodeWalkthroughNoDeps.pipe(
  Component.provide(CopyCode.layer),
  Component.provide(SyncStepUrl.layer),
);
