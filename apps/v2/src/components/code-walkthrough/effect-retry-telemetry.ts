import { Duration, Effect, Schedule } from "effect";

export function traceProducts<A, E, R>(operation: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> {
  return operation.pipe(
    Effect.withSpan("products.get", {
      attributes: { "http.request.method": "GET" },
    }),
  );
}

export function logProductRetries<A, E, R, Output>(
  operation: Effect.Effect<A, E, R>,
  retryPolicy: Schedule.Schedule<Output, E>,
  shouldRetry: (error: E) => boolean,
): Effect.Effect<A, E, R> {
  const observedPolicy = retryPolicy.pipe(
    Schedule.while(({ input }) => shouldRetry(input)),
    Schedule.tap(({ attempt, duration }) =>
      Effect.logDebug("products.retry_scheduled").pipe(
        Effect.annotateLogs({
          operation: "products.get",
          retryNumber: attempt,
          delayMs: Duration.toMillis(duration),
        }),
      ),
    ),
  );
  return traceProducts(operation.pipe(Effect.retry(observedPolicy)));
}
