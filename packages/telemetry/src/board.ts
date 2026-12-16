import { getClient, metrics, startInactiveSpan } from "@sentry/browser";
import type { BoardOperation, BoardOutcome } from "./board-contract";

export function boardEvent(operation: BoardOperation, outcome: BoardOutcome = "success") {
  if (getClient()) {
    metrics.count("board.operations", 1, {
      attributes: { "board.operation": operation, "board.outcome": outcome },
    });
  }
}

export function observeBoard(operation: BoardOperation) {
  if (!getClient()) {
    return (_outcome?: BoardOutcome) => {};
  }
  const start = performance.now();
  const span = startInactiveSpan({
    op: "board",
    name: `board.${operation}`,
    attributes: { "board.operation": operation },
  });
  let done = false;
  return (outcome: BoardOutcome = "success") => {
    if (done) {
      return;
    }
    done = true;
    span.setAttribute("board.outcome", outcome);
    span.setStatus({ code: outcome === "failed" ? 2 : 1 });
    span.end();
    boardEvent(operation, outcome);
    metrics.distribution("board.duration", performance.now() - start, {
      unit: "millisecond",
      attributes: { "board.operation": operation, "board.outcome": outcome },
    });
  };
}

export function boardFootprint(images: number, pixels: number) {
  if (!getClient()) {
    return;
  }
  metrics.distribution("board.images", images);
  metrics.distribution("board.pixels", pixels);
}

export function boardFrameGap(milliseconds: number) {
  if (getClient()) {
    metrics.distribution("board.frame_gap", milliseconds, { unit: "millisecond" });
  }
}
