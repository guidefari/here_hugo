import { HttpError, NetworkError, shouldRetry, sleep } from "./runtime";
import type { Demo, Options } from "./runtime";

export async function run(demo: Demo, { signal }: Options): Promise<Response> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await demo.fetch("/api/products/1", { signal }).catch((error: unknown) => {
        signal?.throwIfAborted();
        throw new NetworkError({ cause: error });
      });
      if (!response.ok) {
        throw new HttpError({ status: response.status });
      }
      return response;
    } catch (error) {
      if (signal?.aborted || attempt === 3 || !shouldRetry(error)) {
        throw error;
      }
      demo.emit({
        phase: "backoff",
        detail: "Waiting before retry; this timer ignores caller cancellation",
      });
      await sleep(demo.backoffMs, { signal: demo.lifetime });
    }
  }
}
