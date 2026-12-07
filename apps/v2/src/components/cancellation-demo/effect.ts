import { Effect, Schedule } from "effect";
import { HttpError, NetworkError, retryable } from "./errors";
import type { Network } from "./network";

export const make = ({ fetch }: Network) => {
  const get = Effect.fnUntraced(function* (url: string) {
    const response = yield* Effect.tryPromise({
      try: (signal) => fetch(url, { signal }),
      catch: (cause) => new NetworkError("Fetch failed", { cause }),
    });
    if (!response.ok) return yield* Effect.fail(new HttpError(response.status));
    return response;
  });

  const retryPolicy = Schedule.spaced("3 seconds").pipe(
    Schedule.upTo({ times: 3 }),
  );

  const getWithRetry = (url: string, signal?: AbortSignal) => {
    const request = get(url).pipe(
      Effect.retry({ schedule: retryPolicy, while: retryable }),
    );
    return Effect.runPromise(request, { signal });
  };
  return getWithRetry;
};
