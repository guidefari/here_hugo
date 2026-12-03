import { expect, it } from "@effect/vitest";
import { serve, sleep } from "bun";
import { Effect } from "effect";

import { HostingCheckFailed, researchPaths, verifyResearchHosting } from "./research-hosting";

const options = { retries: 1, retryDelay: 0, requestTimeoutMs: 100 };
const currentEntry = "/assets/index-current.js";
const previousEntry = "/assets/index-previous.js";

const html = (entry = currentEntry) =>
  new Response(`<!doctype html><html><script type="module" src="${entry}"></script></html>`, {
    headers: { "content-type": "text/html; charset=utf-8" },
  });

interface RecordedRequest {
  readonly path: string;
  readonly method: string;
  readonly occurrence: number;
}

const withHosting = <A, E, R>(
  respond: (request: RecordedRequest) => Response | Promise<Response>,
  use: (origin: URL, requests: ReadonlyArray<RecordedRequest>) => Effect.Effect<A, E, R>,
) =>
  Effect.acquireUseRelease(
    Effect.sync(() => {
      const requests: Array<RecordedRequest> = [];
      const counts = new Map<string, number>();
      const pending = new Set<Promise<Response>>();
      const server = serve({
        hostname: "127.0.0.1",
        port: 0,
        fetch(request) {
          const path = new URL(request.url).pathname;
          const occurrence = (counts.get(path) ?? 0) + 1;
          counts.set(path, occurrence);
          const recorded = { path, method: request.method, occurrence };
          requests.push(recorded);
          const response = Promise.resolve(respond(recorded));
          pending.add(response);
          return response.finally(() => pending.delete(response));
        },
      });
      return { server, requests, pending };
    }),
    ({ server, requests }) => use(server.url, requests),
    ({ server, pending }) =>
      Effect.promise(async () => {
        await server.stop(true);
        await Promise.allSettled(pending);
      }),
  );

it.live("checks all ten Research routes with GET and accepts a shared HTML app entry", () =>
  withHosting(
    () => html(),
    (origin, requests) =>
      Effect.gen(function* () {
        yield* verifyResearchHosting(origin, options);
        const expectedPaths = [
          "/",
          "/reports/sops/",
          "/foundations/networking/",
          "/moodboard/",
          "/wheels/",
          "/gpu/",
          "/gpu/scenes/random-dots",
          "/gpu/scenes/noise-beams",
          "/gpu/scenes/image-mosaic",
          "/gpu/scenes/mosaic-mirror",
        ];
        expect(researchPaths).toEqual(expectedPaths);
        expect(requests.map(({ path }) => path).sort()).toEqual([...expectedPaths].sort());
        expect(requests.every(({ method }) => method === "GET")).toBe(true);
      }),
  ),
);

it.live("rechecks the whole batch and refreshes the root entry while a deployment converges", () =>
  withHosting(
    ({ path, occurrence }) => {
      if (occurrence === 1 && path !== "/reports/sops/") {
        return html(previousEntry);
      }
      return html();
    },
    (origin, requests) =>
      Effect.gen(function* () {
        yield* verifyResearchHosting(origin, options);
        for (const path of researchPaths) {
          expect(requests.filter((request) => request.path === path)).toEqual([
            { path, method: "GET", occurrence: 1 },
            { path, method: "GET", occurrence: 2 },
          ]);
        }
      }),
  ),
);

it.live("fails after the retry budget with the mismatched path and both app entries", () =>
  withHosting(
    ({ path }) => html(path === "/reports/sops/" ? previousEntry : currentEntry),
    (origin, requests) =>
      Effect.gen(function* () {
        const error = yield* Effect.flip(verifyResearchHosting(origin, options));
        expect(error).toBeInstanceOf(HostingCheckFailed);
        expect(error.path).toBe("/reports/sops/");
        expect(error.reason).toContain(currentEntry);
        expect(error.reason).toContain(previousEntry);
        for (const path of researchPaths) {
          expect(requests.filter((request) => request.path === path)).toHaveLength(2);
        }
      }),
  ),
);

for (const status of [302, 404, 503]) {
  it.live(`rejects HTTP ${status} instead of accepting a fallback or following redirects`, () =>
    withHosting(
      ({ path }) => {
        if (path !== "/reports/sops/") {
          return html();
        }
        return new Response("unavailable", {
          status,
          headers: { location: "/redirect-target", "content-type": "text/html" },
        });
      },
      (origin, requests) =>
        Effect.gen(function* () {
          const error = yield* Effect.flip(verifyResearchHosting(origin, options));
          expect(error).toBeInstanceOf(HostingCheckFailed);
          expect(error.path).toBe("/reports/sops/");
          expect(error.reason).toContain(String(status));
          expect(requests.some(({ path }) => path === "/redirect-target")).toBe(false);
        }),
    ),
  );
}

it.live("rejects a non-HTML response even when its body contains an app script", () =>
  withHosting(
    ({ path }) => {
      if (path !== "/reports/sops/") {
        return html();
      }
      return new Response(`<script src="${currentEntry}"></script>`, {
        headers: { "content-type": "text/plain" },
      });
    },
    (origin) =>
      Effect.gen(function* () {
        const error = yield* Effect.flip(verifyResearchHosting(origin, options));
        expect(error).toBeInstanceOf(HostingCheckFailed);
        expect(error.path).toBe("/reports/sops/");
        expect(error.reason).toMatch(/HTML/i);
      }),
  ),
);

it.live("rejects an HTML document without an app entry", () =>
  withHosting(
    ({ path }) => {
      if (path !== "/reports/sops/") {
        return html();
      }
      return new Response("<!doctype html><html><h1>Not the app</h1></html>", {
        headers: { "content-type": "text/html" },
      });
    },
    (origin) =>
      Effect.gen(function* () {
        const error = yield* Effect.flip(verifyResearchHosting(origin, options));
        expect(error).toBeInstanceOf(HostingCheckFailed);
        expect(error.path).toBe("/reports/sops/");
        expect(error.reason).toMatch(/missing app entry/i);
      }),
  ),
);

it.live("bounds stalled HTTP requests and reports a typed failure", () =>
  withHosting(
    async ({ path }) => {
      if (path === "/") {
        await sleep(250);
      }
      return html();
    },
    (origin) =>
      Effect.gen(function* () {
        const error = yield* Effect.flip(verifyResearchHosting(origin, options));
        expect(error).toBeInstanceOf(HostingCheckFailed);
        expect(error.path).toBe("/");
        expect(error.reason).toMatch(/request|timeout|timed out/i);
      }),
  ),
);

it.live("fetches routes concurrently without exceeding four in-flight requests", () => {
  let active = 0;
  let maximum = 0;
  return withHosting(
    async () => {
      active += 1;
      maximum = Math.max(maximum, active);
      try {
        await sleep(10);
        return html();
      } finally {
        active -= 1;
      }
    },
    (origin) =>
      Effect.gen(function* () {
        yield* verifyResearchHosting(origin, options);
        expect(maximum).toBeGreaterThan(1);
        expect(maximum).toBeLessThanOrEqual(4);
      }),
  );
});
