import { importProducts } from "./import-products.ts";
import { makeImportOne } from "./product.ts";
import { fakeSupplier, log, productIds } from "./simulate.ts";

const { fetchProduct, saveProduct } = fakeSupplier({ failId: 5 });
const importOne = makeImportOne(fetchProduct, saveProduct);
const { signal } = new AbortController();

log("importing 8 products, 3 at a time, product 5 will fail");
try {
  await importProducts(productIds, importOne, { concurrency: 3, signal });
  log("import finished");
} catch (error) {
  log(`import rejected: ${String(error)}`);
}
