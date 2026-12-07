import { retryable } from "./errors.ts";
import { get } from "./get.ts";
import { explain, fakeServer, log } from "./simulate.ts";

fakeServer({
  "/api/products": [503],
  "/api/offline": ["drop"],
  "/api/missing": [404],
});

for (const url of ["/api/products", "/api/offline", "/api/missing"]) {
  try {
    await get(url);
  } catch (error) {
    const cause =
      error instanceof Error && error.cause !== undefined
        ? ` (cause ${explain(error.cause)})`
        : "";
    log(
      `get("${url}") threw ${explain(error)}${cause}, retryable: ${retryable(error)}`,
    );
  }
}
