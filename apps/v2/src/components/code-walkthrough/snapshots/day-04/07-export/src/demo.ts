import { Effect, Layer, Stream } from "effect";
import { importRows, Products } from "./export.ts";
import { responseChunks, saveRow } from "./simulation.ts";

export function demo(
  emit: (line: string) => void,
  signal: AbortSignal,
): Promise<void> {
  const rows = new Map<number, string>();
  const catalog = Layer.succeed(Products, {
    save: (row) =>
      saveRow(row, emit).pipe(
        Effect.tap((id) => Effect.sync(() => rows.set(id, row.name))),
      ),
  });
  const job = importRows(responseChunks(emit)).pipe(
    Stream.runForEach((id) => Effect.sync(() => emit(`imported ${id}`))),
    Effect.tap(() => Effect.sync(() => emit(`Stored ${rows.size} products`))),
    Effect.provide(catalog),
  );
  return Effect.runPromise(job, { signal });
}
