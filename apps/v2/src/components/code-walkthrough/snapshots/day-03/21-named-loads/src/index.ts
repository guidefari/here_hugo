import { Effect } from "effect";
import { loadProductPage } from "./product-page/load-product-page.ts";
import { log } from "../simulation/page-services.ts";

log("product page 42");
const { product, stock, reviews } = await Effect.runPromise(
  loadProductPage(42),
);
log(
  `page ready: ${product.name}, ${stock.available} in stock, ${reviews.length} reviews`,
);

log("product page 7, where the stock service is down");
await Effect.runPromise(loadProductPage(7)).catch((error: unknown) => {
  log(`page failed: ${error instanceof Error ? error.message : String(error)}`);
});
