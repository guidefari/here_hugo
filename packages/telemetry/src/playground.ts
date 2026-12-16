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

type OperationAttributes = {
  "playground.operation": PlaygroundOperation;
  "playground.outcome": PlaygroundOutcome;
  "playground.search_mode"?: "literal" | "regex";
};

export function startPlaygroundOperation(
  operation: PlaygroundOperation,
  parent?: PlaygroundObservation,
): PlaygroundObservation {
  const start = performance.now();
  const options: Parameters<typeof startInactiveSpan>[0] = {
    name: `playground.${operation}`,
    op: "playground",
    attributes: { "playground.operation": operation },
  };
  if (parent?.span) {
    options.parentSpan = parent.span;
  }
  const span = getClient() ? startInactiveSpan(options) : undefined;
  let finished = false;
  return {
    span,
    finish(outcome = "success", measures = {}) {
      if (finished) {
        return;
      }
      finished = true;
      const attributes: OperationAttributes = {
        "playground.operation": operation,
        "playground.outcome": outcome,
      };
      if (measures.searchMode) {
        attributes["playground.search_mode"] = measures.searchMode;
      }
      span?.setAttributes(attributes);
      if (measures.matches !== undefined) {
        span?.setAttribute("playground.matches", measures.matches);
      }
      if (measures.files !== undefined) {
        span?.setAttribute("playground.files", measures.files);
      }
      span?.setStatus({ code: outcome === "failed" ? 2 : 1 });
      span?.end();
      if (!getClient()) {
        return;
      }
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
  if (getClient()) {
    metrics.count("playground.actions", 1, { attributes: { "playground.action": action } });
  }
}
