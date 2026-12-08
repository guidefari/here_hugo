import { importProducts } from "./import-products.ts";
import { makeImportOne } from "./product.ts";
import { fakeSupplier, log, productIds } from "./simulate.ts";

const { fetchProduct, saveProduct } = fakeSupplier();
const importOne = makeImportOne(fetchProduct, saveProduct);
const neverCancelled = new AbortController().signal;
const user = new AbortController();

setTimeout(() => {
  log("user cancels");
  user.abort(new Error("Import cancelled by the user"));
}, 600);

log("importing 8 products, 3 at a time, cancelling at 0.60s");
try {
  await importProducts(
    productIds,
    (id) => importOne(id, { signal: neverCancelled }),
    {
      concurrency: 3,
      signal: user.signal,
    },
  );
  log("import finished");
} catch (error) {
  log(`import rejected: ${String(error)}`);
}
