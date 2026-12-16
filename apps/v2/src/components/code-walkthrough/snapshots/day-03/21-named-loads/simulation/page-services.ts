import { Context, Effect, Exit, Schema } from "effect";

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

type Request = "product" | "stock" | "reviews";
type Status = "loading" | "loaded" | "failed" | "interrupted";

export const RequestProgress = Context.Reference<
  (name: Request, status: Status) => void
>("RequestProgress", {
  defaultValue: () => {
    let inFlight = 0;
    return (name, status) => {
      if (status === "loading") {
        inFlight += 1;
        log(`loading ${name} (${inFlight} in flight)`);
        return;
      }
      inFlight -= 1;
      log(
        status === "failed"
          ? `${name} failed: the stock service is down`
          : `${name} ${status}`,
      );
    };
  },
});

const load = <A, E>(name: Request, ms: number, result: Effect.Effect<A, E>) =>
  Effect.gen(function* () {
    const report = yield* RequestProgress;
    report(name, "loading");
    return yield* Effect.sleep(ms).pipe(
      Effect.andThen(result),
      Effect.onExit((exit) =>
        Effect.sync(() => {
          if (Exit.isSuccess(exit)) {
            report(name, "loaded");
          } else {
            report(name, Exit.hasInterrupts(exit) ? "interrupted" : "failed");
          }
        }),
      ),
    );
  });

export const getProduct = (id: number) =>
  load("product", 2500, Effect.succeed<Product>({ id, name: `Product ${id}` }));

export const getStock = (id: number) =>
  id === 7
    ? load(
        "stock",
        1000,
        Effect.fail(
          new StockUnavailable({
            productId: id,
            message: "Stock service is down",
          }),
        ),
      )
    : load("stock", 1500, Effect.succeed<Stock>({ available: 12 }));

export const getReviews = (id: number) =>
  load(
    "reviews",
    2000,
    Effect.succeed<ReadonlyArray<Review>>([{ stars: 5 }, { stars: id % 5 }]),
  );
