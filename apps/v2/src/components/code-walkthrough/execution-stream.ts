import { Effect, Queue, Stream } from "effect";
import type { ExecutionEvent, FramingStep, InlineExecution } from "./execution-state";

export type ExecuteDemo = (
  execution: InlineExecution,
  emit: (line: string) => void,
  signal: AbortSignal,
  display: (step: FramingStep) => void,
) => Promise<void>;

const loadDemo: ExecuteDemo = async (execution, emit, signal, display) => {
  const { runDemo } = await import("./day-04-demos");
  if (!signal.aborted) {
    await runDemo(execution, emit, signal, display);
  }
};

export const liveExecution = (execution: InlineExecution, execute: ExecuteDemo = loadDemo) =>
  Stream.callback<ExecutionEvent>((queue) =>
    Effect.gen(function* () {
      const lifetime = yield* Effect.acquireRelease(
        Effect.sync(() => new AbortController()),
        (controller) => Effect.sync(() => controller.abort()),
      );
      const emit = (event: ExecutionEvent) => {
        if (!lifetime.signal.aborted) {
          Queue.offerUnsafe(queue, event);
        }
      };
      yield* Effect.forkScoped(
        Effect.promise(async () => {
          emit({ type: "started" });
          try {
            await execute(
              execution,
              (text) => emit({ type: "line", text }),
              lifetime.signal,
              (step) => emit({ type: "framing", step }),
            );
            emit({ type: "settled", outcome: "completed" });
          } catch {
            if (!lifetime.signal.aborted) {
              emit({ type: "line", text: "Demo failed. Reset and try again." });
              emit({ type: "settled", outcome: "failed" });
            }
          } finally {
            Queue.endUnsafe(queue);
          }
        }),
      );
    }),
  );
