import { Effect } from "effect";
import {
  getProduct,
  getReviews,
  getStock,
} from "../../simulation/page-services.ts";

export const loadProductPage = (id: number) =>
  Effect.all(
    {
      product: getProduct(id),
      stock: getStock(id),
      reviews: getReviews(id),
    },
    { concurrency: 2 },
  );
