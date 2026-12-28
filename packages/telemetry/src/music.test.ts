import { expect, test } from "vitest";
import { musicJob } from "./music";

test.each([
  ["apple.library", "snapshot", "apple"],
  ["listening.evidence", "history", "listening"],
  ["listening.timeline", "request", "listening"],
  ["listening.recording", "request", "listening"],
  ["spotify.likes", "grant", "spotify"],
  ["spotify.albums", "grant", "spotify"],
] as const)(
  "%s uses its own child operations and stable music metrics",
  async (operation, stage, namespace) => {
    const payloads: Array<unknown> = [];
    const job = musicJob(operation, stage, async (_, options) => {
      const [, , payload] = String(options.body).split("\n");
      if (!payload) {
        throw new Error("Missing Sentry envelope payload");
      }
      payloads.push(JSON.parse(payload));
      return new Response(null);
    });
    job.mark("snapshot");
    expect(await job.finish(false, "storage")).toBe(true);
    const tags = { application: "spotify", operation, stage: "snapshot", reason: "storage" };
    const attributes = {
      application: { value: "spotify" },
      "sentry.environment": { value: "production" },
      operation: { value: operation },
      outcome: { value: "error" },
      stage: { value: "snapshot" },
    };
    expect(payloads).toMatchObject([
      { message: `${operation} failed at snapshot`, tags },
      {
        transaction: operation,
        tags,
        spans: [
          { op: `${namespace}.${stage}`, description: stage },
          { op: `${namespace}.snapshot`, description: "snapshot" },
        ],
      },
      {
        items: [
          { name: "spotify.operations", type: "counter", value: 1, attributes },
          { name: "spotify.duration", type: "distribution", unit: "millisecond", attributes },
        ],
      },
    ]);
  },
);

test("projects only allowlisted failure diagnostics into events and transactions", async () => {
  const bodies: Array<string> = [];
  const job = musicJob("spotify.albums", "provider", async (_, options) => {
    bodies.push(String(options.body));
    return new Response(null);
  });
  const details = {
    category: "http" as const,
    httpStatus: 403,
    message: "PRIVATE_MESSAGE",
    cause: { token: "PRIVATE_TOKEN", url: "https://PRIVATE_URL" },
    accountId: "PRIVATE_ACCOUNT",
    tags: { arbitrary: "PRIVATE_TAG" },
  };
  expect(await job.finish(false, "provider", details)).toBe(true);
  const payloads = bodies.map((body) => {
    const payload: unknown = JSON.parse(body.split("\n")[2] ?? "null");
    return payload;
  });
  expect(payloads).toMatchObject([
    { tags: { error_category: "http", http_status: 403 } },
    { tags: { error_category: "http", http_status: 403 } },
    { items: [{ attributes: { stage: { value: "provider" } } }, {}] },
  ]);
  expect(bodies.join("")).not.toContain("PRIVATE");
  expect(bodies.join("")).not.toMatch(/exception|accountId|arbitrary|cause/);
});

test.each([
  Number.NaN,
  Number.POSITIVE_INFINITY,
  Number.NEGATIVE_INFINITY,
  -1,
  0,
  99,
  600,
  403.5,
  "PRIVATE_STATUS",
])("omits invalid HTTP status %s at the export boundary", async (httpStatus) => {
  const bodies: Array<string> = [];
  const job = musicJob("spotify.albums", "provider", async (_, options) => {
    bodies.push(String(options.body));
    return new Response(null);
  });
  const details = { category: "http" as const, httpStatus: 403 };
  // Simulate an untyped caller without changing the public typed contract.
  Object.assign(details, { httpStatus });
  await job.finish(false, "provider", details);
  expect(bodies.join("")).toContain('"error_category":"http"');
  expect(bodies.join("")).not.toContain("http_status");
  expect(bodies.join("")).not.toContain("PRIVATE");
});

test("omits unknown categories rather than exporting arbitrary strings", async () => {
  const bodies: Array<string> = [];
  const job = musicJob("spotify.albums", "provider", async (_, options) => {
    bodies.push(String(options.body));
    return new Response(null);
  });
  const details = { category: "unknown" as const };
  Object.assign(details, { category: "PRIVATE_CATEGORY" });
  await job.finish(false, "provider", details);
  expect(bodies.join("")).not.toContain("error_category");
  expect(bodies.join("")).not.toContain("PRIVATE");
});
