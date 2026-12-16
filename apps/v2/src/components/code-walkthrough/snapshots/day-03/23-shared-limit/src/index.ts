import { Effect } from "effect";
import { runImports } from "../simulation/users.ts";
import { importProducts } from "./per-import.ts";
import { makeImporter } from "./shared-limit.ts";

console.log("Three requests per import");
await Effect.runPromise(runImports(importProducts));

console.log("Three requests shared by both imports");
await Effect.runPromise(Effect.flatMap(makeImporter, runImports));
