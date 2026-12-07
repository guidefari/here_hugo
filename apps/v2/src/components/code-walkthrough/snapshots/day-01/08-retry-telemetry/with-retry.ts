export type RetryOptions = {
  readonly retries: number;
  readonly shouldRetry: (error: unknown) => boolean;
  readonly delay: (retryIndex: number) => number;
};

export async function withRetry<A>(
  operation: () => Promise<A>,
  options: RetryOptions,
): Promise<A> {
  if (!Number.isSafeInteger(options.retries) || options.retries < 0) {
    throw new RangeError("retries must be a non-negative safe integer");
  }
  for (let retryIndex = 0; ; retryIndex++) {
    try {
      return await operation();
    } catch (error) {
      if (retryIndex >= options.retries || !options.shouldRetry(error)) {
        throw error;
      }
      const delay = options.delay(retryIndex);
      await new Promise<void>((resolve) => {
        setTimeout(resolve, delay);
      });
    }
  }
}
