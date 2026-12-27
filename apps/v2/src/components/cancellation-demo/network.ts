export interface Init {
  readonly signal?: AbortSignal | undefined;
}

export interface Network {
  readonly fetch: (url: string, init?: Init) => Promise<Response>;
  readonly sleep: (ms: number, init?: Init) => Promise<void>;
}

export type NetworkEvent =
  | { readonly type: "request"; readonly attempt: number }
  | {
      readonly type: "response";
      readonly attempt: number;
      readonly status: number;
    }
  | { readonly type: "aborted"; readonly attempt: number };

/**
 * Waits the given number of milliseconds unless the signal aborts first.
 * Aborting clears the timer and rejects with the signal's reason.
 */
export function sleep(ms: number, { signal }: { signal?: AbortSignal } = {}) {
  return new Promise<void>((resolve, reject) => {
    signal?.throwIfAborted();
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

export function simulatedNetwork(
  lifetime: AbortSignal,
  onEvent: (event: NetworkEvent) => void,
  { requestMs = 1800, statuses = [503, 200] } = {},
): Network {
  let attempts = 0;
  const within = (signal: AbortSignal | undefined) =>
    signal ? AbortSignal.any([signal, lifetime]) : lifetime;
  return {
    async fetch(_url, { signal }: Init = {}) {
      const combined = within(signal);
      combined.throwIfAborted();
      attempts += 1;
      const attempt = attempts;
      onEvent({ type: "request", attempt });
      try {
        await sleep(requestMs, { signal: combined });
      } catch (error) {
        onEvent({ type: "aborted", attempt });
        throw error;
      }
      const status = statuses[Math.min(attempt, statuses.length) - 1] ?? 200;
      onEvent({ type: "response", attempt, status });
      return new Response('{"name":"Studio headphones"}', { status });
    },
    sleep: (ms, { signal }: Init = {}) => sleep(ms, { signal: within(signal) }),
  };
}
