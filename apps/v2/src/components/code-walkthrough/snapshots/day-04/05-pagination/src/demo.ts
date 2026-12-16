import { Effect } from "effect";
import { firstFive } from "./pages.ts";

export function demo(
  emit: (line: string) => void,
  signal: AbortSignal,
): Promise<void> {
  return Effect.runPromise(firstFive(emit), { signal });
}
