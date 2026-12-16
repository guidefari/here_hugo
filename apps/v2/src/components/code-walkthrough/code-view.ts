import type { Html } from "effect/ui/html";
import { executionRows } from "./execution-view";
import { permitRows } from "./permit-view";
import type { RunState } from "./run-state";
import type { TraceState } from "./trace-state";
import type { Frame, Walkthrough } from "./schema";
import type { ExecutionState } from "./execution-state";
import { EXECUTION_ROWS } from "./execution-output";

const LINE_HEIGHT = 20 / 13;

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

export function normalizeHoverKey(key: string | null): string | undefined {
  if (key === null) {
    return undefined;
  }
  if (!key.startsWith("prose:")) {
    return key;
  }
  const parts = key.split(":");
  const [, encodedKey, encodedScope, index] = parts;
  if (
    parts.length !== 4 ||
    !encodedKey ||
    !encodedScope ||
    index === undefined ||
    !/^(0|[1-9]\d*)$/.test(index) ||
    !Number.isSafeInteger(Number(index))
  ) {
    return undefined;
  }
  try {
    const codeKey = decodeURIComponent(encodedKey);
    const scope = decodeURIComponent(encodedScope);
    return codeKey.length > 0 && scope.length > 0 ? codeKey : undefined;
  } catch {
    return undefined;
  }
}

export function hoverText(frame: Frame, key: string | null) {
  const codeKey = normalizeHoverKey(key);
  if (codeKey === undefined) {
    return undefined;
  }
  if (key?.startsWith("prose:")) {
    const note = frame.references?.find(
      (reference) => reference.key === codeKey && reference.note !== undefined,
    )?.note;
    if (note !== undefined) {
      return note;
    }
  }
  for (const line of frame.lines) {
    for (const [index, token] of line.tokens.entries()) {
      if (`${line.id}:${index}` === codeKey) {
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
  focusOverride?: ReadonlyArray<string>,
  trace?: TraceState | null,
  run?: RunState | null,
  execution?: ExecutionState | null,
) {
  const lines = new Map(
    walkthrough.frames.flatMap((entry) => entry.lines.map((line) => [line.id, line])),
  );
  for (const line of frame.lines) {
    lines.set(line.id, line);
  }
  const positions = new Map(frame.lines.map((line, index) => [line.id, index]));
  const resting = restingPositions([...lines.keys()], positions);
  const proseKey = hover.active?.startsWith("prose:") ? normalizeHoverKey(hover.active) : undefined;
  const targetLine = frame.lines.find((line) =>
    line.tokens.some(
      (token, index) => token.hover !== undefined && `${line.id}:${index}` === proseKey,
    ),
  );
  const referenced = frame.references?.find((reference) => reference.key === proseKey)?.lines;
  let focus = focusOverride ?? frame.focus;
  if (targetLine) {
    focus = referenced ?? [targetLine.id];
  }
  const hasFocus = focus.length > 0;
  const annotations = executionRows(h, frame, run, trace, execution);
  const annotated = frame.lines.flatMap((line, index) => (annotations.has(line.id) ? [index] : []));
  let annotationHeight = trace?.scenario.startsWith("imports-") ? permitRows : 2;
  if (execution && frame.execution) {
    annotationHeight = EXECUTION_ROWS;
  }
  const height = frame.lines.length + annotated.length * annotationHeight;

  return h.div
    .class("walkthrough-code-scroll")
    .attr("tabindex", "0")
    .attr("role", "region")
    .attr("aria-label", `${frame.filename} code`)
    .children(
      h.pre
        .class("walkthrough-code")
        .style({ height: `calc(${height * LINE_HEIGHT}em + 2 * var(--code-pad))` })
        .children(
          h.code.children(
            [...lines.values()].map((line) => {
              const position = positions.get(line.id);
              const visible = position !== undefined;
              const highlighted = visible && hasFocus && focus.includes(line.id);
              const dimmed = visible && hasFocus && !highlighted;
              const row = position ?? resting.get(line.id) ?? 0;
              const visualRow =
                row + annotated.filter((index) => index < row).length * annotationHeight;
              const annotation = annotations.get(line.id);
              return h.span
                .key(line.id)
                .class(
                  [
                    "walkthrough-line",
                    visible && "is-visible",
                    highlighted && "is-highlighted",
                    dimmed && !annotation && "is-dimmed",
                  ]
                    .filter(Boolean)
                    .join(" "),
                )
                .attr("aria-hidden", `${!visible}`)
                .attr("data-visual-row", String(visualRow + 1))
                .attr("data-extra-rows", annotation ? String(annotationHeight) : undefined)
                .style({ transform: `translateY(${visualRow * LINE_HEIGHT}em)` })
                .children(
                  h.span
                    .class("walkthrough-line-number")
                    .attr("aria-hidden", "true")
                    .children(visible ? `${row + 1}` : ""),
                  line.tokens.map((token, index) => {
                    const key = `${line.id}:${index}`;
                    if (token.hover === undefined || !visible) {
                      return h.span
                        .key(key)
                        .class("walkthrough-token")
                        .style({ "--token-light": token.light, "--token-dark": token.dark })
                        .children(token.text);
                    }
                    const active = hover.active === key;
                    return h.button
                      .key(key)
                      .class(
                        [
                          "walkthrough-hover",
                          active && "is-active",
                          proseKey === key && "is-referenced",
                        ]
                          .filter(Boolean)
                          .join(" "),
                      )
                      .attr("type", "button")
                      .attr("data-hover-key", key)
                      .attr("aria-describedby", active ? TOOLTIP_ID : undefined)
                      .style({ "--token-light": token.light, "--token-dark": token.dark })
                      .on("pointerenter", ({ pointerType }) =>
                        pointerType === "mouse" ? hover.show(key) : undefined,
                      )
                      .on("pointerleave", ({ pointerType }) =>
                        pointerType === "mouse" ? hover.hide(key) : undefined,
                      )
                      .on("focus", hover.show(key))
                      .on("click", hover.show(key))
                      .children(token.text);
                  }),
                  "\n",
                  ...(annotation ? [annotation] : []),
                );
            }),
          ),
        ),
    );
}
