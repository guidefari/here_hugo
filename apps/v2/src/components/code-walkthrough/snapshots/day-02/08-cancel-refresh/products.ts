import { Effect } from "effect";
import { NetworkError, HttpError } from "./errors.ts";

export const get = Effect.fnUntraced(function* (url: string) {
  const response = yield* Effect.tryPromise({
    try: (signal) => fetch(url, { signal }),
    catch: (cause) => new NetworkError("Fetch failed", { cause }),
  });
  if (!response.ok) return yield* Effect.fail(new HttpError(response.status));
  return response;
});
