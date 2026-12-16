import { Effect, Queue, Stream } from "effect";
import { subscribePrices } from "./simulation.ts";

export const livePrices = (emit: (line: string) => void) =>
  Stream.callback<number>(
    (queue) =>
      Effect.acquireRelease(
        Effect.sync(() =>
          subscribePrices((price) => {
            Queue.offerUnsafe(queue, price);
          }, emit),
        ),
        (unsubscribe) => Effect.sync(unsubscribe),
      ),
    { bufferSize: 2, strategy: "sliding" },
  ).pipe(
    Stream.take(4),
    Stream.runForEach(
      Effect.fnUntraced(function* (price) {
        emit(`show price ${price}`);
        yield* Effect.sleep("500 millis");
      }),
    ),
  );
