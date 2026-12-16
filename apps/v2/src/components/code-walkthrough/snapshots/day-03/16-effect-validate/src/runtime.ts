import { Context, Effect } from "effect";
import { makeImportOne } from "./products/import-product.ts";
import { fakeSupplier } from "../simulation/supplier.ts";

export { productIds } from "../simulation/scenario.ts";

const { fetchProduct, saveProduct } = fakeSupplier({ failId: 5 });
const importOne = makeImportOne(fetchProduct, saveProduct);
export const Progress = Context.Service<{
  saved: Set<number>;
  failed: Set<number>;
}>("Progress");

export const importProduct = (id: number) =>
  Effect.gen(function* () {
    const { saved, failed } = yield* Progress;
    yield* importOne(id).pipe(
      Effect.tapError(() => Effect.sync(() => failed.add(id))),
    );
    saved.add(id);
  });
