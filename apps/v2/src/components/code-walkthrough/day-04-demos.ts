import type { FramingStep, InlineExecution } from "./execution-state";

const readingTime = 3500;

export async function runDemo(
  execution: InlineExecution,
  emit: (line: string) => void,
  signal: AbortSignal,
  display?: (step: FramingStep) => void,
): Promise<void> {
  const mode = execution.mode ?? "success";
  if (mode === "fallback") {
    const { demo } = await import("./snapshots/day-04/10-fallback/src/demo");
    if (!signal.aborted && (execution.demo === "typescript" || execution.demo === "effect")) {
      await demo(execution.demo, emit, signal);
    }
    return;
  }
  switch (execution.demo) {
    case "framing": {
      const { showReads } = await import("./snapshots/day-04/01-typescript/src/framing");
      if (!signal.aborted) {
        await showReads(emit, signal, readingTime, display);
      }
      return;
    }
    case "reply": {
      const { showEvents } = await import("./snapshots/day-04/01-typescript/src/show-events");
      if (!signal.aborted) {
        await showEvents(emit, signal, readingTime, display);
      }
      return;
    }
    case "reconnect":
    case "retry": {
      const { demo } = await import("./snapshots/day-04/11-recovery/src/demo");
      if (!signal.aborted) {
        await demo(execution.demo, emit, signal);
      }
      return;
    }
    case "typescript": {
      const { demo } = await import("./snapshots/day-04/01-typescript/src/demo");
      if (!signal.aborted) {
        await demo(mode, emit, signal);
      }
      return;
    }
    case "effect": {
      const { demo } = await import("./snapshots/day-04/02-effect/src/demo");
      if (!signal.aborted) {
        await demo(mode, emit, signal);
      }
      return;
    }
    case "search": {
      const { demo } = await import("./snapshots/day-04/03-search/src/demo");
      if (!signal.aborted) {
        await demo(emit, signal);
      }
      return;
    }
    case "batching": {
      const { demo } = await import("./snapshots/day-04/04-batching/src/demo");
      if (!signal.aborted) {
        await demo(emit, signal);
      }
      return;
    }
    case "pagination": {
      const { demo } = await import("./snapshots/day-04/05-pagination/src/demo");
      if (!signal.aborted) {
        await demo(emit, signal);
      }
      return;
    }
    case "progress": {
      const { demo } = await import("./snapshots/day-04/06-progress/src/demo");
      if (!signal.aborted) {
        await demo(emit, signal);
      }
      return;
    }
    case "export": {
      const { demo } = await import("./snapshots/day-04/07-export/src/demo");
      if (!signal.aborted) {
        await demo(emit, signal);
      }
      return;
    }
    case "polling": {
      const { demo } = await import("./snapshots/day-04/08-polling/src/demo");
      if (!signal.aborted) {
        await demo(emit, signal);
      }
      return;
    }
    case "subscription": {
      const { demo } = await import("./snapshots/day-04/09-subscription/src/demo");
      if (!signal.aborted) {
        await demo(emit, signal);
      }
    }
  }
}
