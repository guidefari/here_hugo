import { Effect } from "effect";
import { runImport } from "./cancel.ts";
import { importProducts } from "./products/import-products.ts";
import { log } from "../simulation/scenario.ts";

const onCancel = Effect.sleep(4000).pipe(
  Effect.tap(() => Effect.sync(() => log("user cancels"))),
);

log(
  "importing 8 products, 3 at a time, finishing current imports after cancellation at 4s",
);
try {
  await Effect.runPromise(runImport(importProducts, onCancel));
  log("import finished");
} catch (error) {
  log(`import rejected: ${String(error)}`);
}
