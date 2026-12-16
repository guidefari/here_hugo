import { Effect } from "effect";
import { importProducts } from "./products/import-products.ts";
import { log } from "../simulation/scenario.ts";
import { productIds, Progress } from "./runtime.ts";

const runImport = Effect.gen(function* () {
  const saved = new Set<number>();
  const failed = new Set<number>();
  const result = yield* importProducts.pipe(
    Effect.provideService(Progress, { saved, failed }),
    Effect.result,
  );
  if (result._tag === "Failure") {
    log(`import rejected: ${String(result.failure)}`);
  } else {
    log("import finished");
  }
  return {
    saved: productIds.filter((id) => saved.has(id)),
    failed: productIds.filter((id) => failed.has(id)),
    remaining: productIds.filter((id) => !saved.has(id) && !failed.has(id)),
  };
});

log(
  "importing 8 products with Effect.validate, 3 at a time, product 5 will fail",
);
const report = await Effect.runPromise(runImport);
log(`report: ${JSON.stringify(report)}`);
