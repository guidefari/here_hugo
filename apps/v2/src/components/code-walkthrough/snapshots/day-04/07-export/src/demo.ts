import { Effect } from "effect";
import { importExport } from "./export.ts";

export function demo(
  emit: (line: string) => void,
  signal: AbortSignal,
): Promise<void> {
  return Effect.runPromise(importExport(emit), { signal });
}
