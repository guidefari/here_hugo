import { Schema } from "effect";

export type Phase = "fetch" | "response" | "backoff" | "aborted" | "complete" | "failed";
export type Event = { readonly phase: Phase; readonly detail: string };
export type Options = { readonly signal?: AbortSignal | undefined };
export type Demo = {
  readonly fetch: (url: string, options?: Options) => Promise<Response>;
  readonly emit: (event: Event) => void;
  readonly backoffMs: number;
  readonly lifetime: AbortSignal;
};
export type Runner = (demo: Demo, options: Options) => Promise<Response>;

export class HttpError extends Schema.TaggedError<HttpError>()("HttpError", {
  status: Schema.Number,
}) {}

export class NetworkError extends Schema.TaggedError<NetworkError>()("NetworkError", {
  cause: Schema.Defect(),
}) {}

export function shouldRetry(error: unknown) {
  return (
    error instanceof NetworkError ||
    (error instanceof HttpError && [502, 503, 504].includes(error.status))
  );
}

export function sleep(ms: number, { signal }: Options = {}): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const abort = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", abort, { once: true });
  });
}

export function fixture(
  emit: Demo["emit"],
  lifetime: AbortSignal,
  { requestMs = 1600, backoffMs = 2200 } = {},
): Demo {
  let attempts = 0;
  return {
    emit,
    lifetime,
    backoffMs,
    async fetch(_url, { signal }: Options = {}) {
      attempts += 1;
      const attempt = attempts;
      const combined = signal ? AbortSignal.any([signal, lifetime]) : lifetime;
      combined.throwIfAborted();
      emit({ phase: "fetch", detail: `Attempt ${attempt} started` });
      try {
        await sleep(requestMs, { signal: combined });
      } catch (error) {
        emit({ phase: "aborted", detail: `Attempt ${attempt} aborted; request timer cleared` });
        throw error;
      }
      const status = attempt === 1 ? 503 : 200;
      emit({ phase: "response", detail: `Attempt ${attempt} received HTTP ${status}` });
      return new Response('{"name":"Studio headphones"}', { status });
    },
  };
}
