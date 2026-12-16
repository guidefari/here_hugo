import {
  BrowserClient,
  defaultStackParser,
  metrics,
  spanStreamingIntegration,
  withScope,
} from "@sentry/browser";
import type { Envelope } from "@sentry/core";
import { expect, test } from "vitest";
import { boardEvent, boardFootprint, boardFrameGap, observeBoard } from "./board";
import { browserOptions } from "./index";
import { metricPrivacyIntegration, routeName } from "./privacy";

test("research exports bounded board measurements without photo URLs, notes or user fields", async () => {
  const envelopes: Array<Envelope> = [];
  const client = new BrowserClient({
    ...browserOptions("research", "test"),
    tracesSampleRate: 1,
    integrations: [spanStreamingIntegration(), metricPrivacyIntegration("research", "test")],
    stackParser: defaultStackParser,
    transport: () => ({
      send: async (envelope) => {
        envelopes.push(envelope);
        return { statusCode: 200 };
      },
      flush: async () => true,
    }),
  });
  client.init();
  withScope((scope) => {
    scope.setClient(client);
    scope.setAttributes({ url: "private-photo", note: "private-note" });
    scope.setUser({ email: "private-user" });
    const finish = observeBoard("full");
    finish("failed");
    finish("cancelled");
    boardEvent("release");
    boardFootprint(2, 300_000);
    boardFrameGap(36);
    metrics.count("board.operations", 1, { attributes: { "board.operation": "private-title" } });
  });
  expect(await client.flush(2000)).toBe(true);
  const payload = JSON.stringify(envelopes);
  for (const name of [
    "board.full",
    "board.operations",
    "board.duration",
    "board.images",
    "board.pixels",
    "board.frame_gap",
    "failed",
    "release",
    "research",
  ]) {
    expect(payload).toContain(name);
  }
  expect(payload).not.toContain("cancelled");
  expect(payload).not.toContain("private-");
  expect(routeName("research", "/e46/?ref=private#private")).toBe("/e46");
  await client.close();
});
