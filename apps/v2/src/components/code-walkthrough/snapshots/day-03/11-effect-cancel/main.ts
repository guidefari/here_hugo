import { Effect } from "effect";
import { importProducts } from "./import-products.ts";
import { makeImportOne } from "./product.ts";
import { log, productIds } from "./simulate.ts";
import { fakeSupplier } from "./supplier.ts";

const { fetchProduct, saveProduct } = fakeSupplier();
const importOne = makeImportOne(fetchProduct, saveProduct);
const user = new AbortController();

setTimeout(() => {
  log("user cancels");
  user.abort();
}, 600);

log(
  "importing 8 products with Effect.forEach, 3 at a time, cancelling at 0.60s",
);
try {
  await Effect.runPromise(
    importProducts(productIds, importOne, { concurrency: 3 }),
    {
      signal: user.signal,
    },
  );
  log("import finished");
} catch (error) {
  log(`import rejected: ${String(error)}`);
}
