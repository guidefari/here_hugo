import { Effect } from "effect";
import { log, products } from "./simulate.ts";
import { importAll } from "./weighted-imports.ts";

log("importing 8 products; the supplier allows 4 units at once");
await Effect.runPromise(importAll(products));
log("import finished");
