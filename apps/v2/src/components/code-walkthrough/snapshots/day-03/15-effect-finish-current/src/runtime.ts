import { makeImportOne } from "./products/import-product.ts";
import { fakeSupplier } from "../simulation/supplier.ts";

export { productIds } from "../simulation/scenario.ts";

const { fetchProduct, saveProduct } = fakeSupplier();
export const importProduct = makeImportOne(fetchProduct, saveProduct);
