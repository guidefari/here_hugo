import { Effect } from "effect";
import { importProducts } from "./import-products.ts";
import { makeImportOne } from "./product.ts";
import { log, productIds } from "./simulate.ts";
import { fakeSupplier } from "./supplier.ts";

const { fetchProduct, saveProduct } = fakeSupplier();
const importOne = makeImportOne(fetchProduct, saveProduct);

log("importing 8 products with Effect.forEach, 3 at a time");
await Effect.runPromise(
  importProducts(productIds, importOne, { concurrency: 3 }),
);
log("import finished");
