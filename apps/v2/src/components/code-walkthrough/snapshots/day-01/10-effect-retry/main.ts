import { Effect } from "effect";
import { request } from "./request.ts";
import { fakeServer, log } from "./simulate.ts";

fakeServer({ "/api/products": [503, "drop", 200] });

const response = await Effect.runPromise(request);
log(`succeeded with ${JSON.stringify(await response.json())}`);
log(
  "Effect.retry ran the loop: two retries, each after a random wait below the schedule's delay",
);
