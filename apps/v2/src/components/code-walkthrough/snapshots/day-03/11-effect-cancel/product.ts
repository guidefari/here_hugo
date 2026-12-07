import { Effect, Schema } from "effect";

export class ProductImportError extends Schema.TaggedError<
  ProductImportError,
  { readonly brand: unique symbol }
>()("ProductImportError", { productId: Schema.Int, message: Schema.String }) {}

export type ImportProduct<E = Error> = (id: number) => Effect.Effect<void, E>;

export const makeImportOne =
  <FetchError, SaveError>(
    fetchProduct: ImportProduct<FetchError>,
    saveProduct: ImportProduct<SaveError>,
  ) =>
  (id: number) =>
    fetchProduct(id).pipe(Effect.andThen(() => saveProduct(id)));
