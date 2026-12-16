import { Effect } from "effect";
import { search } from "./search.ts";

export function demo(
  emit: (line: string) => void,
  signal: AbortSignal,
): Promise<void> {
  return Effect.runPromise(search(emit), { signal });
}
