import { run } from "./refresh-products.ts";
import { scenario } from "./simulate.ts";

await scenario({
  name: "user closes the dashboard during the first refresh",
  leaveAfterMs: 300,
  responses: [{ status: 200, ms: 500 }],
  run,
});

await scenario({
  name: "user closes the dashboard 1.2s into the 3s wait",
  leaveAfterMs: 1700,
  responses: [{ status: 200, ms: 500 }],
  run,
});
