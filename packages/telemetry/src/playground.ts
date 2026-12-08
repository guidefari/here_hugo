import { getClient, metrics, startInactiveSpan } from "@sentry/browser";
import type { Span } from "@sentry/browser";
import type {
  PlaygroundAction,
  PlaygroundOperation,
  PlaygroundOutcome,
} from "./playground-contract";

export type {
  PlaygroundAction,
  PlaygroundOperation,
  PlaygroundOutcome,
} from "./playground-contract";

export interface PlaygroundMeasures {
  readonly matches?: number;
  readonly files?: number;
  readonly searchMode?: "literal" | "regex";
}

export interface PlaygroundObservation {
  readonly span: Span | undefined;
  finish(outcome?: PlaygroundOutcome, measures?: PlaygroundMeasures): void;
}

export function startPlaygroundOperation(
  operation: PlaygroundOperation,
  parent?: PlaygroundObservation,
): PlaygroundObservation {
  const start = performance.now();
  const span = getClient()
    ? startInactiveSpan({
        name: `playground.${operation}`,
        op: "playground",
        attributes: { "playground.operation": operation },
        ...(parent?.span ? { parentSpan: parent.span } : {}),
      })
    : undefined;
  let finished = false;
  return {
    span,
    finish(outcome = "success", measures = {}) {
      if (finished) return;
      finished = true;
      const attributes = {
        "playground.operation": operation,
        "playground.outcome": outcome,
        ...(measures.searchMode ? { "playground.search_mode": measures.searchMode } : {}),
      };
      span?.setAttributes({
        ...attributes,
        ...(measures.matches !== undefined ? { "playground.matches": measures.matches } : {}),
        ...(measures.files !== undefined ? { "playground.files": measures.files } : {}),
      });
      span?.setStatus({ code: outcome === "failed" ? 2 : 1 });
      span?.end();
      if (!getClient()) return;
      metrics.count("playground.operations", 1, { attributes });
      metrics.distribution("playground.duration", performance.now() - start, {
        unit: "millisecond",
        attributes,
      });
      if (measures.matches !== undefined) {
        metrics.distribution("playground.search.matches", measures.matches, { attributes });
      }
      if (measures.files !== undefined) {
        metrics.distribution("playground.workspace.files", measures.files, { attributes });
      }
    },
  };
}

export function recordPlaygroundAction(action: PlaygroundAction): void {
  if (getClient())
    metrics.count("playground.actions", 1, { attributes: { "playground.action": action } });
}
