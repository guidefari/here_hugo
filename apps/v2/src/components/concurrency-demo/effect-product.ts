import { Effect } from "effect";

export type ImportProduct = (id: number) => Effect.Effect<void, Error>;

export const makeImportOne =
  (fetchProduct: ImportProduct, saveProduct: ImportProduct): ImportProduct =>
  (id) =>
    Effect.gen(function* () {
      yield* fetchProduct(id);
      yield* saveProduct(id);
    });
