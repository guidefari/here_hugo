import { SpanStatusCode } from "@opentelemetry/api";
import type { Tracer } from "@opentelemetry/api";
import { withRetry } from "./custom-retry-example";
import type { RetryOptions } from "./custom-retry-example";

export type ProductsTelemetryOptions = {
  readonly tracer: Tracer;
  readonly retry: RetryOptions;
};

export function getProductsWithTelemetry<A>(
  operation: () => Promise<A>,
  options: ProductsTelemetryOptions,
): Promise<A> {
  return options.tracer.startActiveSpan("products.get", async (span) => {
    let attempt = 0;
    try {
      return await withRetry(
        () => {
          span.addEvent("request.attempt", { attempt: ++attempt });
          return operation();
        },
        {
          ...options.retry,
          delay: (retryIndex) => {
            const delayMilliseconds = options.retry.delay(retryIndex);
            span.addEvent("retry.scheduled", {
              "retry.count": retryIndex + 1,
              "retry.delay_ms": delayMilliseconds,
            });
            return delayMilliseconds;
          },
        },
      );
    } catch (error) {
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  });
}
