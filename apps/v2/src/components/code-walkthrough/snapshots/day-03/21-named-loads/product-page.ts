import { Effect } from "effect";
import { getProduct, getReviews, getStock } from "./simulate.ts";

export const loadProductPage = (id: number) =>
  Effect.all(
    {
      product: getProduct(id),
      stock: getStock(id),
      reviews: getReviews(id),
    },
    { concurrency: 2 },
  );
