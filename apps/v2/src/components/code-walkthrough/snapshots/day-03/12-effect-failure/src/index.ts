import { Effect } from "effect";
import { importProducts } from "./products/import-products.ts";
import { log } from "../simulation/scenario.ts";

log(
  "importing 8 products with Effect.forEach, 3 at a time, product 5 will fail",
);
try {
  await Effect.runPromise(importProducts);
  log("import finished");
} catch (error) {
  log(`import rejected: ${String(error)}`);
}
