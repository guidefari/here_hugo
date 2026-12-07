import { getWithRetry } from "./fetch-with-retry.ts";
import { explain, fakeServer, log } from "./simulate.ts";

fakeServer({ "/api/missing": [404], "/api/products": [503] });

for (const url of ["/api/missing", "/api/products"]) {
  try {
    await getWithRetry(url);
  } catch (error) {
    log(`getWithRetry("${url}") gave up with ${explain(error)}`);
  }
}
log(
  "404 is not retryable, so it fails at once; the 503s stop after three retries",
);
