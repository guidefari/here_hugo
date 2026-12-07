import { Effect } from "effect";
import { get } from "./fetch.ts";
import { explain, fakeServer, log } from "./simulate.ts";

fakeServer({
  "/api/products": [200],
  "/api/busy": [503],
  "/api/offline": ["drop"],
});

for (const url of ["/api/products", "/api/busy", "/api/offline"]) {
  const outcome = await Effect.runPromise(
    get(url).pipe(
      Effect.match({
        onFailure: (error) => `failed with ${explain(error)}`,
        onSuccess: (response) => `succeeded with status ${response.status}`,
      }),
    ),
  );
  log(`get("${url}") ${outcome}`);
}
log("one attempt each: get never retries on its own");
