import { getWithRetry } from "./get-with-retry.ts";
import { scenario } from "./simulate.ts";

await scenario({
  name: "user leaves 1.2s into the 3s wait",
  leaveAfterMs: 1700,
  responses: [
    { status: 503, ms: 500 },
    { status: 200, ms: 500 },
  ],
  run: () => getWithRetry("/api/products"),
});
