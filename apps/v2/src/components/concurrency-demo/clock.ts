interface Pending {
  remaining: number;
  startedAt: number;
  handle: ReturnType<typeof setTimeout> | undefined;
  readonly resolve: () => void;
}

export interface PausableClock {
  readonly now: () => number;
  readonly sleep: (
    ms: number,
    options: { readonly signal: AbortSignal },
  ) => Promise<void>;
  readonly pause: () => void;
  readonly resume: () => void;
  readonly paused: () => boolean;
}

export function pausableClock(): PausableClock {
  const origin = performance.now();
  let pausedAt: number | null = null;
  let pausedFor = 0;
  const pending = new Set<Pending>();
  const arm = (entry: Pending) => {
    entry.startedAt = performance.now();
    entry.handle = setTimeout(() => {
      pending.delete(entry);
      entry.resolve();
    }, entry.remaining);
  };
  return {
    now: () => (pausedAt ?? performance.now()) - origin - pausedFor,
    paused: () => pausedAt !== null,
    pause: () => {
      if (pausedAt !== null) {
        return;
      }
      pausedAt = performance.now();
      for (const entry of pending) {
        clearTimeout(entry.handle);
        entry.handle = undefined;
        entry.remaining = Math.max(
          0,
          entry.remaining - (pausedAt - entry.startedAt),
        );
      }
    },
    resume: () => {
      if (pausedAt === null) {
        return;
      }
      pausedFor += performance.now() - pausedAt;
      pausedAt = null;
      for (const entry of pending) {
        arm(entry);
      }
    },
    sleep: (ms, { signal }) =>
      new Promise<void>((resolve, reject) => {
        signal.throwIfAborted();
        const entry: Pending = {
          remaining: ms,
          startedAt: 0,
          handle: undefined,
          resolve: () => {
            signal.removeEventListener("abort", abort);
            resolve();
          },
        };
        const abort = () => {
          clearTimeout(entry.handle);
          pending.delete(entry);
          reject(signal.reason);
        };
        signal.addEventListener("abort", abort, { once: true });
        pending.add(entry);
        if (pausedAt === null) {
          arm(entry);
        }
      }),
  };
}
