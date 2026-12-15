import { Effect, Schema } from "effect";

export class StockUnavailable extends Schema.TaggedError<
  StockUnavailable,
  { readonly brand: unique symbol }
>()("StockUnavailable", { productId: Schema.Int, message: Schema.String }) {}

export interface Product {
  readonly id: number;
  readonly name: string;
}

export interface Stock {
  readonly available: number;
}

export interface Review {
  readonly stars: number;
}

const started = performance.now();

export function log(message: string): void {
  const seconds = ((performance.now() - started) / 1000).toFixed(2);
  console.log(`[${seconds}s] ${message}`);
}

let inFlight = 0;

const load = <A>(name: string, ms: number, result: () => A) =>
  Effect.gen(function* () {
    inFlight += 1;
    log(`loading ${name} (${inFlight} in flight)`);
    yield* Effect.sleep(ms);
    inFlight -= 1;
    log(`${name} loaded`);
    return result();
  }).pipe(
    Effect.onInterrupt(() =>
      Effect.sync(() => {
        inFlight -= 1;
        log(`${name} interrupted`);
      }),
    ),
  );

export const getProduct = (id: number) =>
  load("product", 2500, (): Product => ({ id, name: `Product ${id}` }));

export const getStock = (id: number) =>
  id === 7
    ? Effect.gen(function* () {
        inFlight += 1;
        log(`loading stock (${inFlight} in flight)`);
        yield* Effect.sleep(1000);
        inFlight -= 1;
        log("stock failed: the stock service is down");
        return yield* new StockUnavailable({
          productId: id,
          message: "Stock service is down",
        });
      })
    : load("stock", 1500, (): Stock => ({ available: 12 }));

export const getReviews = (id: number) =>
  load("reviews", 2000, (): ReadonlyArray<Review> => [
    { stars: 5 },
    { stars: id % 5 },
  ]);
