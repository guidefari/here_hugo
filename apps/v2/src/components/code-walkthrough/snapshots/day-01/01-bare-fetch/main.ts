import { get } from "./get.ts";
import { fakeServer, log } from "./simulate.ts";

fakeServer({ "/api/products": [503] });

const response = await get("/api/products");
log(`get resolved with status ${response.status}, ok: ${response.ok}`);
log(
  "nothing was thrown, so a caller that only catches errors never sees the 503",
);
