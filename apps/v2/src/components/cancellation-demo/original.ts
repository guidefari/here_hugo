import { HttpError, NetworkError, shouldRetry, sleep } from "./runtime";
import type { Demo } from "./runtime";

export async function run(demo: Demo): Promise<Response> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await demo.fetch("/api/products/1").catch((error: unknown) => {
        throw new NetworkError({ cause: error });
      });
      if (!response.ok) {
        throw new HttpError({ status: response.status });
      }
      return response;
    } catch (error) {
      if (attempt === 3 || !shouldRetry(error)) {
        throw error;
      }
      demo.emit({ phase: "backoff", detail: "Waiting before retry; caller signal not connected" });
      await sleep(demo.backoffMs, { signal: demo.lifetime });
    }
  }
}
