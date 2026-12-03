import { expect, it } from "@effect/vitest";
import { SpanStatusCode } from "@opentelemetry/api";
import {
  InMemorySpanExporter,
  SimpleSpanProcessor,
  TracerProvider,
} from "@opentelemetry/sdk-trace";
import type { ReadableSpan, SpanExporter } from "@opentelemetry/sdk-trace";
import { getProductsWithTelemetry } from "./retry-telemetry-example";

const retry = { retries: 3, shouldRetry: () => true, delay: () => 0 };

const recordedTelemetry = (spans: ReadonlyArray<ReadableSpan>) =>
  JSON.stringify(
    spans.map(({ name, attributes, events, status, links, resource }) => ({
      name,
      attributes,
      events,
      status,
      links,
      resource: resource.attributes,
    })),
  );

it("ends one successful logical operation span with one attempt and no retries", async () => {
  const exporter = new InMemorySpanExporter();
  const provider = new TracerProvider({
    spanProcessors: [new SimpleSpanProcessor({ exporter })],
  });
  try {
    const products = [{ name: "example" }];
    expect(
      await getProductsWithTelemetry(async () => products, {
        tracer: provider.getTracer("retry-lesson"),
        retry,
      }),
    ).toBe(products);
    await provider.forceFlush();
    const spans = exporter.getFinishedSpans();
    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({
      name: "products.get",
      ended: true,
      status: { code: SpanStatusCode.UNSET },
      attributes: {},
    });
    expect(spans[0]?.events.map(({ name, attributes }) => ({ name, attributes }))).toEqual([
      { name: "request.attempt", attributes: { attempt: 1 } },
    ]);
  } finally {
    await provider.shutdown();
  }
});

it("records retry count and delay but only one recovered operation outcome", async () => {
  const exporter = new InMemorySpanExporter();
  const provider = new TracerProvider({
    spanProcessors: [new SimpleSpanProcessor({ exporter })],
  });
  const secret = "synthetic-private-query-token";
  let attempts = 0;
  try {
    expect(
      await getProductsWithTelemetry(
        async () => {
          if (++attempts < 3) {
            throw new Error(`https://private.invalid/?token=${secret}`);
          }
          return "recovered";
        },
        {
          tracer: provider.getTracer("retry-lesson"),
          retry: { ...retry, delay: (retryIndex) => retryIndex + 1 },
        },
      ),
    ).toBe("recovered");
    await provider.forceFlush();
    const spans = exporter.getFinishedSpans();
    expect(attempts).toBe(3);
    expect(spans).toHaveLength(1);
    expect(spans[0]?.status).toEqual({ code: SpanStatusCode.UNSET });
    expect(spans[0]?.events.map(({ name, attributes }) => ({ name, attributes }))).toEqual([
      { name: "request.attempt", attributes: { attempt: 1 } },
      { name: "retry.scheduled", attributes: { "retry.count": 1, "retry.delay_ms": 1 } },
      { name: "request.attempt", attributes: { attempt: 2 } },
      { name: "retry.scheduled", attributes: { "retry.count": 2, "retry.delay_ms": 2 } },
      { name: "request.attempt", attributes: { attempt: 3 } },
    ]);
    expect(recordedTelemetry(spans)).not.toContain(secret);
  } finally {
    await provider.shutdown();
  }
});

it("ends an exhausted operation with ERROR and preserves the exact private failure", async () => {
  const exporter = new InMemorySpanExporter();
  const provider = new TracerProvider({
    spanProcessors: [new SimpleSpanProcessor({ exporter })],
  });
  const secret = "synthetic-private-error-and-name";
  const failure = new Error(`https://private.invalid/?token=${secret}`);
  failure.name = secret;
  let attempts = 0;
  try {
    await expect(
      getProductsWithTelemetry(
        async () => {
          attempts++;
          throw failure;
        },
        { tracer: provider.getTracer("retry-lesson"), retry },
      ),
    ).rejects.toBe(failure);
    await provider.forceFlush();
    const spans = exporter.getFinishedSpans();
    expect(attempts).toBe(4);
    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({
      name: "products.get",
      ended: true,
      status: { code: SpanStatusCode.ERROR },
      attributes: {},
    });
    expect(spans[0]?.events.filter(({ name }) => name === "retry.scheduled")).toHaveLength(3);
    expect(spans[0]?.events.filter(({ name }) => name === "request.attempt")).toHaveLength(4);
    expect(recordedTelemetry(spans)).not.toContain(secret);
  } finally {
    await provider.shutdown();
  }
});

it("preserves arbitrary non-Error thrown values without recording them", async () => {
  const exporter = new InMemorySpanExporter();
  const provider = new TracerProvider({
    spanProcessors: [new SimpleSpanProcessor({ exporter })],
  });
  const failure = { token: "synthetic-private-non-error" };
  try {
    await expect(
      getProductsWithTelemetry(
        async () => {
          throw failure;
        },
        {
          tracer: provider.getTracer("retry-lesson"),
          retry: { ...retry, shouldRetry: () => false },
        },
      ),
    ).rejects.toBe(failure);
    await provider.forceFlush();
    const spans = exporter.getFinishedSpans();
    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({
      ended: true,
      status: { code: SpanStatusCode.ERROR },
    });
    expect(spans[0]?.events.map(({ name }) => name)).toEqual(["request.attempt"]);
    expect(recordedTelemetry(spans)).not.toContain(failure.token);
  } finally {
    await provider.shutdown();
  }
});

it("does not replace success or original failure when an SDK exporter throws", async () => {
  const exporter = new InMemorySpanExporter();
  let exports = 0;
  const unavailable: SpanExporter = {
    export: () => {
      exports++;
      throw new Error("export unavailable");
    },
    shutdown: async () => {},
  };
  const provider = new TracerProvider({
    spanProcessors: [
      new SimpleSpanProcessor({ exporter }),
      new SimpleSpanProcessor({ exporter: unavailable }),
    ],
  });
  try {
    const tracer = provider.getTracer("retry-lesson");
    expect(await getProductsWithTelemetry(async () => "done", { tracer, retry })).toBe("done");
    const failure = new Error("original request failure");
    await expect(
      getProductsWithTelemetry(
        async () => {
          throw failure;
        },
        {
          tracer,
          retry: { ...retry, retries: 0 },
        },
      ),
    ).rejects.toBe(failure);
    await provider.forceFlush();
    expect(exports).toBe(2);
    const spans = exporter.getFinishedSpans();
    expect(spans).toHaveLength(2);
    expect(spans.map(({ ended, status }) => ({ ended, status }))).toEqual([
      { ended: true, status: { code: SpanStatusCode.UNSET } },
      { ended: true, status: { code: SpanStatusCode.ERROR } },
    ]);
  } finally {
    await provider.shutdown();
  }
});
