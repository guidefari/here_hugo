import { NetworkError, HttpError, retryable } from "./errors.ts";
import { getProductsWithTelemetry } from "./retry-telemetry.ts";
import { explain, fakeServer, log } from "./simulate.ts";
import { consoleTracer } from "./tracer.ts";

fakeServer({ "/api/products": [503, "drop", 200], "/api/missing": [404] });

async function get(url: string): Promise<Response> {
  const response = await fetch(url, { method: "GET" }).catch(
    (cause: unknown) => {
      throw new NetworkError("Fetch failed", { cause });
    },
  );
  if (!response.ok) throw new HttpError(response.status);
  return response;
}

const retry = {
  retries: 3,
  shouldRetry: retryable,
  delay: (retryIndex: number) => Math.random() * 250 * 2 ** retryIndex,
};

for (const url of ["/api/products", "/api/missing"]) {
  try {
    const response = await getProductsWithTelemetry(() => get(url), {
      tracer: consoleTracer,
      retry,
    });
    log(`${url} succeeded with status ${response.status}`);
  } catch (error) {
    log(`${url} failed with ${explain(error)}`);
  }
}
