import { importProducts } from "./import-products.ts";
import { makeImportOne } from "./product.ts";
import {
  fakeSupplier,
  log,
  productIds,
  ProductImportError,
} from "./simulate.ts";
import type { ImportProduct } from "./contracts.ts";

const { fetchProduct, saveProduct } = fakeSupplier({ failId: 5 });
const importOne = makeImportOne(fetchProduct, saveProduct);
const { signal } = new AbortController();

async function runImport() {
  const saved = new Set<number>();
  const failed = new Set<number>();
  const track: ImportProduct = async (id, options) => {
    try {
      await importOne(id, options);
      saved.add(id);
    } catch (error) {
      if (error instanceof ProductImportError) failed.add(error.productId);
      throw error;
    }
  };

  try {
    await importProducts(productIds, track, { concurrency: 3, signal });
    log("import finished");
  } catch (error) {
    if (!(error instanceof ProductImportError)) throw error;
    log(`import rejected: ${String(error)}`);
  }
  return {
    saved: productIds.filter((id) => saved.has(id)),
    failed: productIds.filter((id) => failed.has(id)),
    remaining: productIds.filter((id) => !saved.has(id) && !failed.has(id)),
  };
}

log("importing 8 products, 3 at a time, product 5 will fail");
const report = await runImport();
log(`report: ${JSON.stringify(report)}`);
