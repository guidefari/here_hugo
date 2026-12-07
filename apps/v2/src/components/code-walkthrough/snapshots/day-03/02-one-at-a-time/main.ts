import { makeImportOne } from "./product.ts";
import { fakeSupplier, log, productIds } from "./simulate.ts";

const { fetchProduct, saveProduct } = fakeSupplier();
const importOne = makeImportOne(fetchProduct, saveProduct);
const { signal } = new AbortController();

log("importing 8 products, one at a time");
for (const id of productIds) {
  await importOne(id, { signal });
}
log("import finished");
