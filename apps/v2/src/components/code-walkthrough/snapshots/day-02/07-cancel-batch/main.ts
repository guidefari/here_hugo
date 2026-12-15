import { run } from "./load-products.ts";
import { scenario } from "./simulate.ts";

await scenario({
  name: "user leaves 2.5s into the batch",
  leaveAfterMs: 2500,
  responses: [
    { status: 200, ms: 4000 },
    { status: 200, ms: 5000 },
    { status: 200, ms: 3500 },
  ],
  run,
});
