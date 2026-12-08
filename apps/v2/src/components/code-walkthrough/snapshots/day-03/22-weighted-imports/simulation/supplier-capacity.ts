import { Effect } from "effect";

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

const importMs = new Map([
  [1, 300],
  [2, 900],
  [3, 600],
  [4, 600],
  [5, 200],
  [6, 300],
  [7, 600],
  [8, 300],
]);

const started = performance.now();

export function log(message: string): void {
  const seconds = ((performance.now() - started) / 1000).toFixed(2);
  console.log(`[${seconds}s] ${message}`);
}

let unitsInUse = 0;

const describe = (product: Product) =>
  `product ${product.id}${product.gallery ? " (gallery, 2 units)" : " (1 unit)"}`;

export const importProduct = (product: Product) =>
  Effect.gen(function* () {
    const units = product.gallery ? 2 : 1;
    unitsInUse += units;
    log(`${describe(product)} importing (${unitsInUse} of 4 units in use)`);
    yield* Effect.sleep(importMs.get(product.id) ?? 300);
    unitsInUse -= units;
    log(`product ${product.id} imported (${unitsInUse} of 4 units in use)`);
  });
