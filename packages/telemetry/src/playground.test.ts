import {
  BrowserClient,
  defaultStackParser,
  metrics,
  spanStreamingIntegration,
  withScope,
} from "@sentry/browser";
import type { Envelope, StreamedSpanEnvelope, MetricEnvelope } from "@sentry/core";
import { describe, expect, test } from "vitest";
import { browserOptions } from "./index";
import { startPlaygroundOperation, recordPlaygroundAction } from "./playground";
import { scrubMetric, scrubSpan, metricPrivacyIntegration } from "./privacy";

describe("playground observability", () => {
  test("retains only bounded operation fields, timings and parentage", () => {
    const result = scrubSpan(
      {
        name: "secret query",
        trace_id: "0123456789abcdef0123456789abcdef",
        span_id: "0123456789abcdef",
        parent_span_id: "fedcba9876543210",
        start_timestamp: 1,
        end_timestamp: 2,
        status: "ok",
        is_segment: false,
        attributes: {
          "sentry.op": "playground",
          "playground.operation": "search",
          "playground.outcome": "success",
          "playground.matches": 3,
          "playground.search_mode": "regex",
          query: "synthetic-secret",
          source: "synthetic-secret",
          "playground.path": "synthetic-secret",
        },
      },
      "blog",
    );
    expect(result.name).toBe("playground.search");
    expect(result.parent_span_id).toBe("fedcba9876543210");
    expect(result.attributes["playground.matches"]).toBe(3);
    expect(JSON.stringify(result)).not.toContain("secret");
    expect(scrubMetric({ name: "secret", value: 1, type: "counter" })).toBeNull();
    expect(
      scrubMetric({ name: "playground.duration", value: Infinity, type: "distribution" }),
    ).toBeNull();
  });

  test("exports real SDK spans and unsampled metrics without private scope or payload data", async () => {
    const envelopes: Array<Envelope> = [];
    const client = new BrowserClient({
      ...browserOptions("blog", "test"),
      tracesSampleRate: 1,
      integrations: [spanStreamingIntegration(), metricPrivacyIntegration()],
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
      scope.setUser({ email: "synthetic-private-email" });
      scope.setAttributes({ source: "synthetic-private-source" });
      const run = startPlaygroundOperation("run");
      const install = startPlaygroundOperation("install", run);
      install.finish("success");
      run.finish("cancelled");
      run.finish("failed");
      recordPlaygroundAction("search.open");
      metrics.count("playground.actions", 1, {
        attributes: { "playground.action": "tab.open", query: "synthetic-private-query" },
      });
    });
    expect(await client.flush(2000)).toBe(true);
    const payload = JSON.stringify(envelopes);
    expect(payload).toContain("playground.operations");
    expect(payload).toContain("playground.duration");
    expect(payload).toContain("playground.run");
    expect(payload).toContain("playground.install");
    expect(payload).toContain("cancelled");
    expect(payload).not.toContain("synthetic-private");
    expect(payload).not.toContain('"failed"');
    const spans = envelopes.flatMap((envelope) =>
      envelope[1]
        .filter((item): item is StreamedSpanEnvelope[1][number] => item[0].type === "span")
        .flatMap(([, container]) => container.items),
    );
    const parent = spans.find((span) => span.name === "playground.run");
    const child = spans.find((span) => span.name === "playground.install");
    expect(child?.parent_span_id).toBe(parent?.span_id);
    expect(child?.trace_id).toBe(parent?.trace_id);
    const counters = envelopes
      .flatMap((envelope) =>
        envelope[1]
          .filter((item): item is MetricEnvelope[1][number] => item[0].type === "trace_metric")
          .flatMap(([, container]) => container.items),
      )
      .filter((metric) => metric.name === "playground.operations");
    expect(counters).toHaveLength(2);
    await client.close(2000);
  });

  test("counts operations even when traces are not sampled", async () => {
    const envelopes: Array<Envelope> = [];
    const client = new BrowserClient({
      ...browserOptions("blog"),
      tracesSampleRate: 0,
      integrations: [spanStreamingIntegration(), metricPrivacyIntegration()],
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
      startPlaygroundOperation("search").finish("success", { matches: 0, searchMode: "literal" });
    });
    await client.flush(2000);
    const payload = JSON.stringify(envelopes);
    expect(payload).toContain("playground.operations");
    expect(payload).toContain("playground.search.matches");
    expect(payload).not.toContain('"type":"span"');
    await client.close(2000);
  });
});
