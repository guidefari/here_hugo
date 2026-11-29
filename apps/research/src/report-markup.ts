import { Component, Mount } from "@effect/ui";
import { Effect, Schema } from "effect";

export const RenderReportMarkup = Mount.make(
  "RenderReportMarkup",
  { args: { html: Schema.String } },
  (node: HTMLDivElement, { html }) => Effect.sync(() => {
    node.innerHTML = html;
    return Component.noop;
  }),
);
