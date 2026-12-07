import { NetworkError, HttpError, retryable } from "./errors.ts";
import { fakeServer, log } from "./simulate.ts";
import { withRetry } from "./with-retry.ts";

fakeServer({ "/api/products": [503, "drop", 200] });

async function get(url: string): Promise<Response> {
  const response = await fetch(url, { method: "GET" }).catch(
    (cause: unknown) => {
      throw new NetworkError("Fetch failed", { cause });
    },
  );
  if (!response.ok) throw new HttpError(response.status);
  return response;
}

const response = await withRetry(() => get("/api/products"), {
  retries: 3,
  shouldRetry: retryable,
  delay: (retryIndex) => Math.random() * 250 * 2 ** retryIndex,
});
const products = await response.json();
log(`products: ${JSON.stringify(products)}`);
