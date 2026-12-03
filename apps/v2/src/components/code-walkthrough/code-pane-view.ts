import type { Html } from "effect/ui/html";
import { codeView } from "./code-view";
import type { HoverMessages } from "./code-view";
import type { Frame, Walkthrough } from "./schema";

export function codePaneView<Msg>(
  h: Html.H<Msg>,
  walkthrough: Walkthrough,
  frame: Frame,
  state: {
    readonly copy: "Idle" | "Copied" | "Failed";
    readonly expanded: boolean;
    readonly presentation: boolean;
  },
  messages: {
    readonly copy: Msg;
    readonly toggle: Msg;
    readonly hover: HoverMessages<Msg>;
  },
) {
  return h.div.class("walkthrough-code-pane").children(
    h.div.class("walkthrough-toolbar").children(
      h.span.class("walkthrough-filename").children(frame.filename),
      h.span
        .class("walkthrough-copy-status")
        .attr("role", "status")
        .children(
          state.copy === "Copied" ? "Copied" : "",
          state.copy === "Failed" ? "Clipboard unavailable, select the code instead" : "",
        ),
      h.button.attr("type", "button").on("click", messages.copy).children("Copy code"),
      ...(!state.presentation
        ? [
            h.button
              .class("walkthrough-focus-toggle")
              .attr("type", "button")
              .attr("aria-pressed", state.expanded ? "true" : "false")
              .on("click", messages.toggle)
              .children(state.expanded ? "Exit focus" : "Focus view"),
          ]
        : []),
    ),
    codeView(h, walkthrough, frame, messages.hover),
  );
}
