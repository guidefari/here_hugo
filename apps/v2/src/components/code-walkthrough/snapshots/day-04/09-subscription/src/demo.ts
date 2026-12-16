import { Effect } from "effect";
import { livePrices } from "./subscription.ts";

export function demo(
  emit: (line: string) => void,
  signal: AbortSignal,
): Promise<void> {
  return Effect.runPromise(livePrices(emit), { signal });
}
