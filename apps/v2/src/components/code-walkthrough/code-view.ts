import type { Html } from "effect/ui/html";
import type { Frame, Walkthrough } from "./schema";

export function codeView<Msg>(h: Html.H<Msg>, walkthrough: Walkthrough, frame: Frame) {
  const lines = new Map(
    walkthrough.frames.flatMap((entry) => entry.lines.map((line) => [line.id, line])),
  );
  const positions = new Map(frame.lines.map((line, index) => [line.id, index]));

  return h.div
    .class("walkthrough-code-scroll")
    .attr("tabindex", "0")
    .attr("role", "region")
    .attr("aria-label", `${frame.filename} code`)
    .children(
      h.pre
        .class("walkthrough-code")
        .style({ height: `${Math.max(frame.lines.length, 5) * 1.65 + 2}em` })
        .children(
          h.code.children(
            [...lines.values()].map((line) => {
              const position = positions.get(line.id);
              const visible = position !== undefined;
              const focused = frame.focus.length === 0 || frame.focus.includes(line.id);
              return h.span
                .key(line.id)
                .class(
                  `walkthrough-line${visible ? " is-visible" : ""}${focused ? " is-focused" : ""}`,
                )
                .attr("aria-hidden", `${!visible}`)
                .style({ transform: `translateY(${(position ?? 0) * 1.65}em)` })
                .children(
                  h.span
                    .class("walkthrough-line-number")
                    .attr("aria-hidden", "true")
                    .children(visible ? `${position + 1}` : ""),
                  line.tokens.map((token, index) =>
                    h.span
                      .key(`${line.id}:${index}`)
                      .style({ color: token.color })
                      .children(token.text),
                  ),
                  "\n",
                );
            }),
          ),
        ),
    );
}
