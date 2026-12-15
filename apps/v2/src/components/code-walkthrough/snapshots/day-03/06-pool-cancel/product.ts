import type { ImportProduct } from "./contracts.ts";

export const makeImportOne =
  (fetchProduct: ImportProduct, saveProduct: ImportProduct): ImportProduct =>
  async (id, options) => {
    await fetchProduct(id, options);
    await saveProduct(id, options);
  };
