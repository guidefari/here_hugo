import { Duration, Effect, Schedule } from "effect";
import { HttpError, NetworkError, shouldRetry } from "./runtime";
import type { Demo, Options } from "./runtime";

export function run(demo: Demo, { signal }: Options): Promise<Response> {
  const get = Effect.fnUntraced(function* () {
    const response = yield* Effect.tryPromise({
      try: (signal) => demo.fetch("/api/products/1", { signal }),
      catch: (cause) => new NetworkError({ cause }),
    });
    if (!response.ok) {
      return yield* Effect.fail(new HttpError({ status: response.status }));
    }
    return response;
  });

  const retryPolicy = Schedule.spaced(Duration.millis(demo.backoffMs)).pipe(
    Schedule.upTo({ times: 3 }),
    Schedule.while(({ input }) => shouldRetry(input)),
    Schedule.tap(() =>
      Effect.sync(() => {
        demo.emit({ phase: "backoff", detail: "Waiting before retry; schedule is interruptible" });
      }),
    ),
  );

  const operationSignal = signal ? AbortSignal.any([signal, demo.lifetime]) : demo.lifetime;
  return Effect.runPromise(get().pipe(Effect.retry(retryPolicy)), { signal: operationSignal });
}
