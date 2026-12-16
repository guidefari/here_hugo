import { Effect } from "effect";
import { watchJob } from "./poll.ts";

export function demo(
  emit: (line: string) => void,
  signal: AbortSignal,
): Promise<void> {
  return Effect.runPromise(watchJob(emit), { signal });
}
