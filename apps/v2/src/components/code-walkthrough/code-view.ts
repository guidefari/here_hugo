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

export const TOOLTIP_ID = "walkthrough-type-tooltip";

export interface HoverMessages<Msg> {
  readonly active: string | null;
  readonly show: (key: string) => Msg;
  readonly hide: (key: string) => Msg;
}

export function hoverText(frame: Frame, key: string | null) {
  if (key === null) {
    return undefined;
  }
  for (const line of frame.lines) {
    for (const [index, token] of line.tokens.entries()) {
      if (`${line.id}:${index}` === key) {
        return token.hover;
      }
    }
  }
  return undefined;
}

export function codeView<Msg>(
  h: Html.H<Msg>,
  walkthrough: Walkthrough,
  frame: Frame,
  hover: HoverMessages<Msg>,
) {
  const lines = new Map(
    walkthrough.frames.flatMap((entry) => entry.lines.map((line) => [line.id, line])),
  );
  for (const line of frame.lines) {
    lines.set(line.id, line);
  }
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
                  line.tokens.map((token, index) => {
                    const key = `${line.id}:${index}`;
                    if (token.hover === undefined || !visible) {
                      return h.span.key(key).style({ color: token.color }).children(token.text);
                    }
                    const active = hover.active === key;
                    return h.button
                      .key(key)
                      .class(active ? "walkthrough-hover is-active" : "walkthrough-hover")
                      .attr("type", "button")
                      .attr("data-hover-key", key)
                      .attr("aria-describedby", active ? TOOLTIP_ID : undefined)
                      .style({ color: token.color })
                      .on("pointerenter", ({ pointerType }) =>
                        pointerType === "mouse" ? hover.show(key) : undefined,
                      )
                      .on("pointerleave", ({ pointerType }) =>
                        pointerType === "mouse" ? hover.hide(key) : undefined,
                      )
                      .on("focus", hover.show(key))
                      .on("blur", hover.hide(key))
                      .on("click", hover.show(key))
                      .children(token.text);
                  }),
                  "\n",
                );
            }),
          ),
        ),
    );
}
