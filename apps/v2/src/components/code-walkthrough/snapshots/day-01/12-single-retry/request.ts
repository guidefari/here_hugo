import { Duration, Effect, Random, Schedule } from "effect";
import { NetworkError, HttpError, retryable } from "./errors.ts";

const get = Effect.fn("get")(function* (url: string) {
  const response = yield* Effect.tryPromise({
    try: (signal) => fetch(url, { signal }),
    catch: (cause) => new NetworkError("Fetch failed", { cause }),
  });
  if (!response.ok) return yield* Effect.fail(new HttpError(response.status));
  return response;
});

export const request = get("/api/products").pipe(
  Effect.retry({ times: 1, while: retryable }),
  Effect.withSpan("products.get"),
);
