import { Effect } from "effect";
import { importUntilCancelled } from "./cancel.ts";
import { makeImportOne } from "./product.ts";
import { log, productIds } from "./simulate.ts";
import { fakeSupplier } from "./supplier.ts";

const { fetchProduct, saveProduct } = fakeSupplier();
const importOne = makeImportOne(fetchProduct, saveProduct);
const onCancel = Effect.sleep(600).pipe(
  Effect.tap(() => Effect.sync(() => log("user cancels"))),
);

log(
  "importing 8 products with Effect.forEach, 3 at a time, cancelling at 0.60s",
);
try {
  await Effect.runPromise(
    importUntilCancelled(productIds, importOne, { concurrency: 3 }, onCancel),
  );
  log("import finished");
} catch (error) {
  log(`import rejected: ${String(error)}`);
}
