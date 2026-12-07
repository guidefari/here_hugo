import { NetworkError, HttpError, retryable } from "./errors.ts";
import { sleep } from "./sleep.ts";

export async function getWithRetry(
  url: string,
  signal?: AbortSignal,
): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { signal }).catch((cause: unknown) => {
        throw new NetworkError("Fetch failed", { cause });
      });
      if (!response.ok) throw new HttpError(response.status);
      return response;
    } catch (error) {
      signal?.throwIfAborted();
      if (!retryable(error)) throw error;
      if (attempt === 3) throw error;
      await sleep(3000, { signal });
    }
  }
}
