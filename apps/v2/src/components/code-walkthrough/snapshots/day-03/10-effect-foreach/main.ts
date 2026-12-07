import { Effect } from "effect";
import { importProducts } from "./import-products.ts";
import { log } from "./simulate.ts";

log("importing 8 products with Effect.forEach, 3 at a time");
await Effect.runPromise(importProducts);
log("import finished");
