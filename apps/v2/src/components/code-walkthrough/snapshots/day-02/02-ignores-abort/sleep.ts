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
