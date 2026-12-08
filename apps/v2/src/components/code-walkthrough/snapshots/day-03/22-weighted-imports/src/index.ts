import { Effect } from "effect";
import { log, products } from "../simulation/supplier-capacity.ts";
import { importAll } from "./products/weighted-imports.ts";

log("importing 8 products; the supplier allows 4 units at once");
await Effect.runPromise(importAll(products));
log("import finished");
