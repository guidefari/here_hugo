import { run } from "./load-products.ts";
import { scenario } from "./simulate.ts";

await scenario({
  name: "user leaves 1.2s into the batch",
  leaveAfterMs: 1200,
  responses: [{ status: 200, ms: 2000 }],
  run,
});
