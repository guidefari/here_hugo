import { Effect } from "effect";
import { NetworkError, HttpError } from "./errors.ts";

/**
 * Makes one request, succeeding with a Response.
 * HttpError structurally fits NetworkError, so TypeScript simplifies their error union to NetworkError.
 */
export const get = Effect.fnUntraced(function* (url: string) {
  const response = yield* Effect.tryPromise({
    try: (signal) => fetch(url, { signal }),
    catch: (cause) => new NetworkError("Fetch failed", { cause }),
  });
  if (!response.ok) return yield* Effect.fail(new HttpError(response.status));
  return response;
});
