import { get } from "./get.ts";
import { explain, fakeServer, log } from "./simulate.ts";

fakeServer({ "/api/products": [503], "/api/offline": ["drop"] });

for (const url of ["/api/products", "/api/offline"]) {
  try {
    await get(url);
  } catch (error) {
    log(`get("${url}") threw ${explain(error)}`);
  }
}
log(
  "the 503 is now an HttpError, but a dropped connection still escapes as a bare TypeError",
);
