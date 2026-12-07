export interface FakeResponse {
  readonly status: number;
  readonly ms: number;
}

let started = performance.now();

export function log(message: string): void {
  const seconds = ((performance.now() - started) / 1000).toFixed(2);
  console.log(`[${seconds}s] ${message}`);
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(2)}s`;

function fakeServer(responses: ReadonlyArray<FakeResponse>) {
  const server = { requests: 0 };
  const fakeFetch = (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const signal = init?.signal ?? undefined;
    if (signal?.aborted) {
      return Promise.reject(signal.reason);
    }
    server.requests += 1;
    const number = server.requests;
    const path =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.pathname
          : input.url;
    const { status, ms } = responses[
      Math.min(number, responses.length) - 1
    ] ?? {
      status: 200,
      ms: 0,
    };
    log(`request ${number} sent: GET ${path}`);
    return new Promise<Response>((resolve, reject) => {
      const abort = () => {
        clearTimeout(timer);
        log(`request ${number} aborted`);
        reject(signal?.reason);
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", abort);
        log(`request ${number} answered ${status}`);
        resolve(new Response(status === 200 ? "[]" : null, { status }));
      }, ms);
      signal?.addEventListener("abort", abort, { once: true });
    });
  };
  globalThis.fetch = Object.assign(fakeFetch, { preconnect() {} });
  return server;
}

export async function scenario(options: {
  readonly name: string;
  readonly leaveAfterMs: number;
  readonly responses: ReadonlyArray<FakeResponse>;
  readonly run: (signal: AbortSignal) => Promise<unknown>;
}): Promise<void> {
  started = performance.now();
  const server = fakeServer(options.responses);
  log(`scenario: ${options.name}`);
  const controller = new AbortController();
  let leftAt: number | undefined;
  const timer = setTimeout(() => {
    leftAt = performance.now();
    log("user leaves");
    controller.abort();
  }, options.leaveAfterMs);
  const outcome = await options.run(controller.signal).then(
    () => "completed",
    () => "cancelled",
  );
  clearTimeout(timer);
  const when =
    leftAt === undefined
      ? "before the user left"
      : `${seconds(performance.now() - leftAt)} after the user left`;
  const requests =
    options.responses.length === 0
      ? ""
      : ` after ${server.requests} request(s)`;
  log(`${outcome}${requests}, ${when}`);
}
