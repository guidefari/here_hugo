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

const retryPolicy = Schedule.exponential("250 millis").pipe(
  Schedule.modifyDelay(({ duration }) =>
    Random.nextBetween(0, Duration.toMillis(duration)),
  ),
  Schedule.upTo({ times: 3 }),
);

const observedPolicy = retryPolicy.pipe(
  Schedule.while(({ input }) => retryable(input)),
  Schedule.tap(({ attempt, duration }) =>
    Effect.logDebug("products.retry_scheduled", {
      retryNumber: attempt,
      delayMs: Duration.toMillis(duration),
    }),
  ),
);

export const request = get("/api/products").pipe(
  Effect.retry(observedPolicy),
  Effect.withSpan("products.get"),
);
