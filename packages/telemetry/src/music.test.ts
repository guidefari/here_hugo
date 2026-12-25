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
