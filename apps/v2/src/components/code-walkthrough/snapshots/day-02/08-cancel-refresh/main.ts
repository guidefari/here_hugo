import { run } from "./refresh-products.ts";
import { scenario } from "./simulate.ts";

await scenario({
  name: "user closes the dashboard during the first refresh",
  leaveAfterMs: 1200,
  responses: [{ status: 200, ms: 2000 }],
  run,
});

await scenario({
  name: "user closes the dashboard 1.5s into the second 3s wait",
  leaveAfterMs: 8500,
  responses: [{ status: 200, ms: 2000 }],
  run,
});
