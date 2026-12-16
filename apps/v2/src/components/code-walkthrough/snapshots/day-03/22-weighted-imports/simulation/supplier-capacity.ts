import { Context, Effect, Exit } from "effect";

export interface Product {
  readonly id: number;
  readonly gallery: boolean;
}

export const products: ReadonlyArray<Product> = [
  { id: 1, gallery: false },
  { id: 2, gallery: true },
  { id: 3, gallery: false },
  { id: 4, gallery: true },
  { id: 5, gallery: false },
  { id: 6, gallery: false },
  { id: 7, gallery: true },
  { id: 8, gallery: false },
];

export const importMs = new Map([
  [1, 1500],
  [2, 4500],
  [3, 3000],
  [4, 3000],
  [5, 1000],
  [6, 1500],
  [7, 3000],
  [8, 1500],
]);

const started = performance.now();

export function log(message: string): void {
  const seconds = ((performance.now() - started) / 1000).toFixed(2);
  console.log(`[${seconds}s] ${message}`);
}

const describe = (product: Product) =>
  `product ${product.id}${product.gallery ? " (gallery, 2 units)" : " (1 unit)"}`;

export const ImportProgress = Context.Reference<
  (product: Product, status: "importing" | "imported" | "interrupted") => void
>("ImportProgress", {
  defaultValue: () => {
    let unitsInUse = 0;
    return (product, status) => {
      const units = product.gallery ? 2 : 1;
      if (status === "importing") {
        unitsInUse += units;
        log(`${describe(product)} importing (${unitsInUse} of 4 units in use)`);
      } else {
        unitsInUse -= units;
        log(
          `product ${product.id} ${status} (${unitsInUse} of 4 units in use)`,
        );
      }
    };
  },
});

export const importProduct = (product: Product) =>
  Effect.gen(function* () {
    const report = yield* ImportProgress;
    report(product, "importing");
    yield* Effect.sleep(importMs.get(product.id) ?? 1500).pipe(
      Effect.onExit((exit) =>
        Effect.sync(() =>
          report(product, Exit.isSuccess(exit) ? "imported" : "interrupted"),
        ),
      ),
    );
  });
