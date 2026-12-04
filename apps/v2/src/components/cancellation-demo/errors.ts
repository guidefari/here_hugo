export class NetworkError extends Error {}

export class HttpError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

export const retryable = (cause: unknown): boolean =>
  cause instanceof NetworkError ||
  (cause instanceof HttpError && [502, 503, 504].includes(cause.status));
