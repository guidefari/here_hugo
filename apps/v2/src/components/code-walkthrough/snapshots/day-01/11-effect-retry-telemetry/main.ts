import { Effect } from "effect";
import { observe } from "./observe.ts";
import { request } from "./request.ts";
import { fakeServer, log } from "./simulate.ts";

fakeServer({ "/api/products": [503, "drop", 200] });

const response = await Effect.runPromise(observe(request));
log(`succeeded with status ${response.status}`);
log(
  "one products.get span wraps a get span per attempt; each retry logged its planned delay",
);
