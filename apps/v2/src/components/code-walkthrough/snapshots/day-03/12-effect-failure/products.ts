import { makeImportOne } from "./product.ts";
import { fakeSupplier } from "./supplier.ts";

export { productIds } from "./simulate.ts";

const { fetchProduct, saveProduct } = fakeSupplier({ failId: 5 });
export const importProduct = makeImportOne(fetchProduct, saveProduct);
