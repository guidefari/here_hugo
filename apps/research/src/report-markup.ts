import { Component, Mount } from "effect/ui";
import { Effect, Schema } from "effect";

function isArrowControl(target: EventTarget | null): boolean {
  if (target === null || !("tagName" in target) || !("type" in target)) {
    return false;
  }
  return target.tagName === "INPUT" && (target.type === "radio" || target.type === "range");
}

function stopArrowOnControl(event: KeyboardEvent) {
  if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && isArrowControl(event.target)) {
    event.stopPropagation();
  }
}

export const RenderReportMarkup = Mount.make(
  "RenderReportMarkup",
  { args: { html: Schema.String } },
  (node: HTMLDivElement, { html }) =>
    Effect.sync(() => {
      node.innerHTML = html;
      node.onkeydown = stopArrowOnControl;
      return Component.noop;
    }),
);
