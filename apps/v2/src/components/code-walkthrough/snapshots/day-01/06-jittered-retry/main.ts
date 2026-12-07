import { getWithRetry } from "./fetch-with-retry.ts";
import { fakeServer, log } from "./simulate.ts";

fakeServer({ "/api/products": [503, 503, 200] });

const response = await getWithRetry("/api/products");
log(`succeeded with ${JSON.stringify(await response.json())}`);
log(
  "each retry waited a random time below 250ms, then 500ms; compare the server timestamps",
);
