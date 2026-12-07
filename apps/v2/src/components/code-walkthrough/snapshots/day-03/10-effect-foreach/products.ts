import { makeImportOne } from "./product.ts";
import { fakeSupplier } from "./supplier.ts";

export { productIds } from "./simulate.ts";

const { fetchProduct, saveProduct } = fakeSupplier();
export const importProduct = makeImportOne(fetchProduct, saveProduct);
