import { Effect } from "effect";
import { ReplyStore, saveReply } from "./batch.ts";
import { deltas, memory } from "./simulation.ts";

export function demo(
  emit: (line: string) => void,
  signal: AbortSignal,
): Promise<void> {
  const program = Effect.gen(function* () {
    yield* saveReply(deltas(emit));
    const store = yield* ReplyStore;
    emit(`Reconnected: ${yield* store.latest}`);
  });
  return Effect.runPromise(program.pipe(Effect.provide(memory(emit))), {
    signal,
  });
}
