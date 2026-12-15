import { getWithRetry } from "./get-with-retry.ts";
import { scenario } from "./simulate.ts";

await scenario({
  name: "user leaves 1.2s into request 1",
  leaveAfterMs: 1200,
  responses: [{ status: 200, ms: 1800 }],
  run: (signal) => getWithRetry("/api/products", signal),
});

await scenario({
  name: "user leaves 1.2s into the 3s wait",
  leaveAfterMs: 3000,
  responses: [
    { status: 503, ms: 1800 },
    { status: 200, ms: 1800 },
  ],
  run: (signal) => getWithRetry("/api/products", signal),
});
