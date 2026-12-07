import { describe, expect, it } from "vitest";
import { snapshots } from "./index";
import { snapshotRunner } from "./run-snapshot";

const output = snapshotRunner();

const requests = (lines: ReadonlyArray<string>, path: string) =>
  lines.filter(
    (line) => line.includes(`server: request`) && line.includes(` to ${path} `),
  ).length;

const expected = new Map(
  Object.entries({
    "day-01/01-bare-fetch": {
      requests: { "/api/products": 1 },
      result: "status 503, ok: false",
    },
    "day-01/02-check-response": {
      requests: { "/api/products": 1, "/api/offline": 1 },
      result: 'get("/api/offline") threw TypeError: fetch failed',
    },
    "day-01/03-classify-failures": {
      requests: { "/api/products": 1, "/api/offline": 1, "/api/missing": 1 },
      result:
        "threw NetworkError: Fetch failed (cause TypeError: fetch failed), retryable: true",
    },
    "day-01/04-retry-loop": {
      requests: { "/api/products": 3 },
      result: "succeeded with",
    },
    "day-01/05-retry-budget": {
      requests: { "/api/missing": 1, "/api/products": 4 },
      result: 'getWithRetry("/api/products") gave up with HttpError: HTTP 503',
    },
    "day-01/06-jittered-retry": {
      requests: { "/api/products": 3 },
      result: "succeeded with",
    },
    "day-01/07-with-retry": {
      requests: { "/api/products": 3 },
      result: "products: ",
    },
    "day-01/08-retry-telemetry": {
      requests: { "/api/products": 3, "/api/missing": 1 },
      result: "span products.get ended, status ERROR",
    },
    "day-01/09-effect-get": {
      requests: { "/api/products": 1, "/api/busy": 1, "/api/offline": 1 },
      result: 'get("/api/offline") failed with NetworkError',
    },
    "day-01/10-effect-retry": {
      requests: { "/api/products": 3 },
      result: "succeeded with",
    },
    "day-01/11-effect-retry-telemetry": {
      requests: { "/api/products": 3 },
      result: "span products.get ended: Success",
    },
    "day-01/12-single-retry": {
      requests: { "/api/products": 2 },
      result: "request gave up with HttpError: HTTP 503",
    },
  }),
);

describe("running Day 1 snapshots under Node", () => {
  const day01 = snapshots.filter(({ id }) => id.startsWith("day-01/"));

  it("covers every Day 1 snapshot", () => {
    expect(day01.map(({ id }) => id)).toEqual([...expected.keys()]);
  });

  it.concurrent.each(day01)(
    "$id makes the expected requests and reports its outcome",
    async (snapshot) => {
      const lines = await output(snapshot.id);
      const outcome = expected.get(snapshot.id);
      expect(outcome).toBeDefined();
      for (const [path, count] of Object.entries(outcome?.requests ?? {})) {
        expect(requests(lines, path)).toBe(count);
      }
      expect(
        lines.some((line) => line.includes(outcome?.result ?? "missing")),
      ).toBe(true);
      expect(lines.every((line) => /^\[\d+\.\d{2}s\] /.test(line))).toBe(true);
    },
    20_000,
  );

  it.concurrent("plain retries wait a jittered delay below each cap", async () => {
    const lines = await output("day-01/08-retry-telemetry");
    const delays = lines.flatMap((line) => {
      const match = /"retry\.count":(\d+),"retry\.delay_ms":([\d.]+)/.exec(
        line,
      );
      return match
        ? [{ retry: Number(match[1]), delay: Number(match[2]) }]
        : [];
    });
    expect(delays.map(({ retry }) => retry)).toEqual([1, 2]);
    for (const { retry, delay } of delays) {
      expect(delay).toBeLessThan(250 * 2 ** (retry - 1));
    }
  });

  it.concurrent("Effect logs each scheduled retry inside one parent span", async () => {
    const lines = await output("day-01/11-effect-retry-telemetry");
    const logs = lines.filter((line) =>
      line.includes("debug products.retry_scheduled"),
    );
    expect(logs.map((line) => /"retryNumber":(\d+)/.exec(line)?.[1])).toEqual([
      "1",
      "2",
    ]);
    expect(
      lines.filter((line) => line.includes("span get started")),
    ).toHaveLength(3);
    expect(
      lines.findIndex((line) => line.includes("span products.get started")),
    ).toBe(0);
  });
});
