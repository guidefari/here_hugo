import { Effect, Layer, Stream } from "effect";
import { Products, results } from "./search.ts";
import { searchProducts, typedQueries } from "./simulation.ts";

export function demo(
  emit: (line: string) => void,
  signal: AbortSignal,
): Promise<void> {
  const catalog = Layer.succeed(Products, {
    search: (query) => searchProducts(query, emit),
  });
  const show = results(typedQueries(emit)).pipe(
    Stream.runForEach((result) => Effect.sync(() => emit(`show ${result}`))),
    Effect.provide(catalog),
  );
  return Effect.runPromise(show, { signal });
}
