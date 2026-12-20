import { Effect, Layer, Stream } from "effect";
import { firstFive, Products } from "./pages.ts";
import { fetchPage } from "./simulation.ts";

export function demo(
  emit: (line: string) => void,
  signal: AbortSignal,
): Promise<void> {
  const catalog = Layer.succeed(Products, {
    fetchPage: (cursor) => fetchPage(cursor, emit),
  });
  const show = firstFive.pipe(
    Stream.runForEach((product) =>
      Effect.sync(() => emit(`product ${product.id}`)),
    ),
    Effect.provide(catalog),
  );
  return Effect.runPromise(show, { signal });
}
