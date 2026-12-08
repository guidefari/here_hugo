import { Effect } from "effect";
import { importExport } from "./exports/import-export.ts";
import { log } from "../simulation/export-rows.ts";

await Effect.runPromise(importExport("products.csv"));
log("import finished");
