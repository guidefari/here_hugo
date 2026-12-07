export class NetworkError extends Error {}

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`HTTP ${status}`);
    this.status = status;
  }
}

/**
 * Returns true for NetworkError or HttpError with status 502, 503, or 504.
 * Returns false for all other causes.
 */
export const retryable = (cause: unknown): boolean =>
  cause instanceof NetworkError ||
  (cause instanceof HttpError && [502, 503, 504].includes(cause.status));
