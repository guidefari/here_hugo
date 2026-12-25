import type { Line } from "@here/annotated-code";
import type { HtmlBuilder } from "../ui-types";
import { DispatchedYieldTraceAction, ResetYieldTrace, UndidYieldTraceAction } from "../app";
import type { Message, Model } from "../app";
import compiledTraces from "../../.generated/yield-trace-tokens.json";
import { evaluateYieldTrace, resolveYieldTraceScenario } from "./scenarios";
import type { TraceStatus } from "./scenarios";
import "./styles.css";

const linesByScenario: Readonly<Record<string, ReadonlyArray<Line>>> = compiledTraces;

function gutterIcon(status: TraceStatus): string {
  switch (status) {
    case "paused":
      return "❚❚";
    case "done":
      return "✓";
    case "error":
      return "✕";
    case "running":
    case "idle":
      return "▶";
  }
}

export function yieldTraceView(model: Model, scenarioId: string, h: HtmlBuilder<Message>) {
  const scenario = resolveYieldTraceScenario(scenarioId);
  const history = model.yieldTraceActions[scenario.id] ?? [];
  const snap = evaluateYieldTrace(scenario.id, history);
  const skipped = new Set(snap.skippedLines);
  const compiledLines = linesByScenario[scenario.id] ?? [];
  const lineById = new Map(compiledLines.map((entry) => [entry.id, entry]));
  const canUndo = history.length > 0;

  return h.figure
    .key(`yield-trace:${scenario.id}`)
    .class(`yield-trace is-${snap.status}`)
    .attr("aria-label", `Interactive execution trace: ${scenario.label}`)
    .children(
      h.div.class("yt-bar").children(
        h.div
          .class("yt-bar-title")
          .children(
            h.span.class("yt-file").children(scenario.file),
            h.span.class(`yt-badge is-${snap.status}`).children(snap.statusLabel),
          ),
        h.div
          .class("yt-bar-controls")
          .attr("role", "group")
          .attr("aria-label", `${scenario.label} history controls`)
          .children(
            h.button
              .attr("type", "button")
              .class("yt-mini-btn")
              .attr("aria-label", `Undo ${scenario.label} step`)
              .attr("disabled", canUndo ? undefined : "")
              .on("click", UndidYieldTraceAction({ scenario: scenario.id }))
              .children("← Undo"),
            h.button
              .attr("type", "button")
              .class("yt-mini-btn")
              .attr("aria-label", `Reset ${scenario.label} trace`)
              .attr("disabled", canUndo ? undefined : "")
              .on("click", ResetYieldTrace({ scenario: scenario.id }))
              .children("↺ Reset"),
          ),
      ),
      h.div.class("yt-split").children(
        h.div
          .class("yt-code-pane")
          .attr("tabindex", "0")
          .attr("role", "region")
          .attr("aria-label", `${scenario.label} source code`)
          .children(
            h.pre.class("yt-code").children(
              h.code.children(
                scenario.lines.map((rawLine, index) => {
                  const isActive = rawLine.id === snap.activeLine;
                  const isSkipped = skipped.has(rawLine.id);
                  const tokens = lineById.get(rawLine.id)?.tokens ?? [
                    { text: rawLine.text, light: "inherit", dark: "inherit" },
                  ];
                  return h.span
                    .key(`${scenario.id}:${rawLine.id}`)
                    .class(
                      [
                        "yt-line",
                        isActive && `is-active is-${snap.status}`,
                        isSkipped && "is-skipped",
                      ]
                        .filter(Boolean)
                        .join(" "),
                    )
                    .children(
                      h.span
                        .class("yt-gutter")
                        .attr("aria-hidden", "true")
                        .children(
                          h.span.class("yt-num").children(`${index + 1}`),
                          h.span
                            .class("yt-pointer")
                            .children(isActive ? gutterIcon(snap.status) : isSkipped ? "×" : " "),
                        ),
                      h.span
                        .class("yt-line-text")
                        .children(
                          tokens.length > 0
                            ? tokens.map((token, tokIdx) =>
                                h.span
                                  .key(`${rawLine.id}:${tokIdx}`)
                                  .class("yt-tok")
                                  .style({ "--tok-light": token.light, "--tok-dark": token.dark })
                                  .children(token.text),
                              )
                            : " ",
                        ),
                      "\n",
                    );
                }),
              ),
            ),
          ),
        h.div
          .class("yt-trace-pane")
          .attr("aria-live", "polite")
          .children(
            h.div.class("yt-trace-head").children("Execution trace"),
            h.ol
              .class("yt-trace-list")
              .attr("aria-label", `${scenario.label} execution trace`)
              .children(
                snap.trace.map((entry, idx) => {
                  const isLatest = idx === snap.trace.length - 1;
                  return h.li
                    .key(`${idx}:${entry.call}`)
                    .class(
                      ["yt-trace-row", isLatest && "is-latest", entry.tone && `is-${entry.tone}`]
                        .filter(Boolean)
                        .join(" "),
                    )
                    .children(
                      h.code.class("yt-trace-call").children(entry.call),
                      h.code.class("yt-trace-result").children(`→ ${entry.result}`),
                    );
                }),
              ),
            h.div.class("yt-state-bar").children(
              h.div.class("yt-locals").children(
                snap.locals.map((entry) =>
                  h.span
                    .key(entry.name)
                    .class(
                      ["yt-local", entry.changed && "is-changed", entry.muted && "is-muted"]
                        .filter(Boolean)
                        .join(" "),
                    )
                    .children(
                      h.span.class("yt-local-name").children(`${entry.name}=`),
                      h.code.class("yt-local-val").children(entry.value),
                    ),
                ),
              ),
              snap.consoleLogs.length > 0
                ? h.div
                    .class("yt-console")
                    .children(
                      h.span.class("yt-console-label").children("console:"),
                      h.code.class("yt-console-val").children(snap.consoleLogs.join(" · ")),
                    )
                : null,
            ),
          ),
      ),
      h.div.class("yt-dock").children(
        h.p.class("yt-note").children(snap.note),
        h.div
          .class("yt-actions")
          .attr("role", "group")
          .attr("aria-label", `${scenario.label} next actions`)
          .children(
            snap.actions.length > 0
              ? snap.actions.map((option) =>
                  h.button
                    .key(option.id)
                    .attr("type", "button")
                    .class(
                      [
                        "yt-action-btn",
                        option.primary && "is-primary",
                        option.tone && `is-${option.tone}`,
                      ]
                        .filter(Boolean)
                        .join(" "),
                    )
                    .on(
                      "click",
                      DispatchedYieldTraceAction({ scenario: scenario.id, action: option.id }),
                    )
                    .children(
                      h.code.class("yt-action-code").children(option.label),
                      " ",
                      h.span.class("yt-action-hint").children(option.hint),
                    ),
                )
              : [
                  h.button
                    .key("replay")
                    .attr("type", "button")
                    .class("yt-action-btn is-primary")
                    .on("click", ResetYieldTrace({ scenario: scenario.id }))
                    .children(
                      h.span.class("yt-action-code").children("↺ Run again"),
                      " ",
                      h.span.class("yt-action-hint").children("try another branch"),
                    ),
                ],
          ),
      ),
    );
}
