import { getWithRetry } from "./fetch-with-retry.ts";
import { fakeServer, log } from "./simulate.ts";

fakeServer({ "/api/products": [503, "drop", 200] });

const response = await getWithRetry("/api/products");
log(`succeeded with ${JSON.stringify(await response.json())}`);
log(
  "no limit and no wait: a server that never recovers would keep this loop busy forever",
);
