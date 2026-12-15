export type Reply = number | "drop";

const latencyMs = 1800;
const started = performance.now();

export function log(message: string): void {
  const seconds = ((performance.now() - started) / 1000).toFixed(2);
  console.log(`[${seconds}s] ${message}`);
}

export function explain(error: unknown): string {
  return error instanceof Error
    ? `${error.constructor.name}: ${error.message}`
    : String(error);
}

export function fakeServer(
  routes: Readonly<Record<string, ReadonlyArray<Reply>>>,
): void {
  const requests = new Map<string, number>();
  const fakeFetch = (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const path =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.pathname
          : input.url;
    const count = (requests.get(path) ?? 0) + 1;
    requests.set(path, count);
    const replies = routes[path] ?? [404];
    const reply = replies[Math.min(count, replies.length) - 1] ?? 404;
    const signal = init?.signal;
    return new Promise<Response>((resolve, reject) => {
      signal?.throwIfAborted();
      const abort = () => {
        clearTimeout(timer);
        log(`server: request ${count} to ${path} aborted`);
        reject(signal?.reason);
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", abort);
        if (reply === "drop") {
          log(`server: request ${count} to ${path} -> connection dropped`);
          reject(new TypeError("fetch failed"));
          return;
        }
        log(`server: request ${count} to ${path} -> ${reply}`);
        resolve(
          reply < 400
            ? Response.json({ products: ["kettle", "toaster"] })
            : new Response(null, { status: reply }),
        );
      }, latencyMs);
      signal?.addEventListener("abort", abort, { once: true });
    });
  };
  globalThis.fetch = Object.assign(fakeFetch, { preconnect: () => {} });
}
