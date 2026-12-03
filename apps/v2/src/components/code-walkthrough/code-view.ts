import type { Html } from "effect/ui/html";
import type { Frame, Walkthrough } from "./schema";

const LINE_HEIGHT = 1.75;

function restingPositions(order: ReadonlyArray<string>, positions: ReadonlyMap<string, number>) {
  const resting = new Map<string, number>();
  let previous = -1;
  for (const id of order) {
    const position = positions.get(id);
    if (position === undefined) {
      resting.set(id, previous + 1);
    } else {
      previous = position;
    }
  }
  return resting;
}

export function codeView<Msg>(h: Html.H<Msg>, walkthrough: Walkthrough, frame: Frame) {
  const lines = new Map(
    walkthrough.frames.flatMap((entry) => entry.lines.map((line) => [line.id, line])),
  );
  const positions = new Map(frame.lines.map((line, index) => [line.id, index]));
  const resting = restingPositions([...lines.keys()], positions);
  const hasFocus = frame.focus.length > 0;

  return h.div
    .class("walkthrough-code-scroll")
    .attr("tabindex", "0")
    .attr("role", "region")
    .attr("aria-label", `${frame.filename} code`)
    .children(
      h.pre
        .class("walkthrough-code")
        .style({ height: `calc(${frame.lines.length * LINE_HEIGHT}em + 2 * var(--code-pad))` })
        .children(
          h.code.children(
            [...lines.values()].map((line) => {
              const position = positions.get(line.id);
              const visible = position !== undefined;
              const highlighted = visible && hasFocus && frame.focus.includes(line.id);
              const dimmed = visible && hasFocus && !highlighted;
              const row = position ?? resting.get(line.id) ?? 0;
              return h.span
                .key(line.id)
                .class(
                  [
                    "walkthrough-line",
                    visible && "is-visible",
                    highlighted && "is-highlighted",
                    dimmed && "is-dimmed",
                  ]
                    .filter(Boolean)
                    .join(" "),
                )
                .attr("aria-hidden", `${!visible}`)
                .style({ transform: `translateY(${row * LINE_HEIGHT}em)` })
                .children(
                  h.span
                    .class("walkthrough-line-number")
                    .attr("aria-hidden", "true")
                    .children(visible ? `${row + 1}` : ""),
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
