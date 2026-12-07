import { Effect } from "effect";
import { observe } from "./observe.ts";
import { request } from "./request.ts";
import { explain, fakeServer, log } from "./simulate.ts";

fakeServer({ "/api/products": [503, 503, 200] });

const outcome = await Effect.runPromise(
  observe(request).pipe(
    Effect.match({
      onFailure: (error) => `gave up with ${explain(error)}`,
      onSuccess: (response) => `succeeded with status ${response.status}`,
    }),
  ),
);
log(`request ${outcome}`);
log(
  "this caller allows one immediate retry, so the third response never gets requested",
);
