import { Effect, Layer, Stream } from "effect";
import { livePrices, Prices } from "./subscription.ts";
import { subscribePrices } from "./simulation.ts";

export function demo(
  emit: (line: string) => void,
  signal: AbortSignal,
): Promise<void> {
  const feed = Layer.succeed(Prices, {
    subscribe: (listener) => Effect.sync(() => subscribePrices(listener, emit)),
  });
  const panel = livePrices.pipe(
    Stream.runForEach((price) =>
      Effect.gen(function* () {
        emit(`show price ${price}`);
        yield* Effect.sleep("500 millis");
      }),
    ),
    Effect.provide(feed),
  );
  return Effect.runPromise(panel, { signal });
}
