import { Effect } from "effect";
import { importExport } from "./import-export.ts";
import { log } from "./simulate.ts";

await Effect.runPromise(importExport("products.csv"));
log("import finished");
