import { Effect } from "effect";
import { runImport } from "./cancel.ts";
import { importProducts } from "./products/import-products.ts";
import { log } from "../simulation/scenario.ts";

const onCancel = Effect.sleep(600).pipe(
  Effect.tap(() => Effect.sync(() => log("user cancels"))),
);

log(
  "importing 8 products with Effect.forEach, 3 at a time, cancelling at 0.60s",
);
try {
  await Effect.runPromise(runImport(importProducts, onCancel));
  log("import finished");
} catch (error) {
  log(`import rejected: ${String(error)}`);
}
