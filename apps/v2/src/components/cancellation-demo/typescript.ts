import { HttpError, NetworkError, shouldRetry, sleep } from "./runtime";
import type { Demo, Options } from "./runtime";

export async function run(demo: Demo, { signal }: Options): Promise<Response> {
  const operationSignal = signal ? AbortSignal.any([signal, demo.lifetime]) : demo.lifetime;
  for (let attempt = 0; ; attempt += 1) {
    operationSignal.throwIfAborted();
    try {
      const response = await demo
        .fetch("/api/products/1", { signal: operationSignal })
        .catch((error: unknown) => {
          operationSignal.throwIfAborted();
          throw new NetworkError({ cause: error });
        });
      if (!response.ok) {
        throw new HttpError({ status: response.status });
      }
      return response;
    } catch (error) {
      if (operationSignal.aborted || attempt === 3 || !shouldRetry(error)) {
        throw error;
      }
      demo.emit({ phase: "backoff", detail: "Waiting before retry; timer observes cancellation" });
      await sleep(demo.backoffMs, { signal: operationSignal });
    }
  }
}
