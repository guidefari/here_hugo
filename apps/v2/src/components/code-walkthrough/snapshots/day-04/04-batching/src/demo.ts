import { Effect } from "effect";
import { sendBatches } from "./batch.ts";

export function demo(
  emit: (line: string) => void,
  signal: AbortSignal,
): Promise<void> {
  return Effect.runPromise(sendBatches(emit), { signal });
}
