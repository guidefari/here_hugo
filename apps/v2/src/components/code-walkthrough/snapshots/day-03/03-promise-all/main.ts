import { importProducts } from "./import-products.ts";
import { makeImportOne } from "./product.ts";
import { fakeSupplier, log, productIds } from "./simulate.ts";

const { fetchProduct, saveProduct } = fakeSupplier();
const importOne = makeImportOne(fetchProduct, saveProduct);
const { signal } = new AbortController();

log("importing 8 products with Promise.all, which ignores concurrency: 3");
await importProducts(productIds, importOne, { concurrency: 3, signal });
log("import finished");
