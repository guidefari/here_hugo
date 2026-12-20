import { Context, Effect, Queue, Stream } from "effect";

type Listener = (price: number) => void;
type Unsubscribe = () => void;

export class Prices extends Context.Service<
  Prices,
  {
    readonly subscribe: (onPrice: Listener) => Effect.Effect<Unsubscribe>;
  }
>()("market/Prices") {}

export const livePrices = Stream.callback<number, never, Prices>(
  (queue) =>
    Effect.acquireRelease(
      Prices.use(({ subscribe }) =>
        subscribe((price) => Queue.offerUnsafe(queue, price)),
      ),
      (unsubscribe) => Effect.sync(unsubscribe),
    ),
  { bufferSize: 2, strategy: "sliding" },
).pipe(Stream.take(4));
