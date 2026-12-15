import { getWithRetry } from "./get-with-retry.ts";
import { scenario } from "./simulate.ts";

await scenario({
  name: "two 503s, then a 200, and the user never leaves",
  leaveAfterMs: 10_000,
  responses: [
    { status: 503, ms: 1800 },
    { status: 503, ms: 1800 },
    { status: 200, ms: 1800 },
  ],
  run: () => getWithRetry("/api/products"),
});
