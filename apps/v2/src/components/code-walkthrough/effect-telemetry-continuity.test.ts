import { expect, it } from "@effect/vitest";
import { Duration, Effect, Exit, Logger, References, Schedule, Tracer } from "effect";
import { compile } from "./compile";
import type { SourceFrame } from "./compile";
import { day01Frames } from "./day-01";
import {
  effectRetryTelemetryHoverSymbols,
  makeEffectRetryTelemetryFrames,
} from "./effect-retry-telemetry-frames";

function fixture() {
  const base = day01Frames.find(({ title }) => title === "Compose them at the call site");
  if (!base) {
    throw new Error("Missing concrete Effect request frame");
  }
  return { base, frames: makeEffectRetryTelemetryFrames(base.lines) };
}

const code = (frame: SourceFrame) => frame.lines.map(({ text }) => text).join("\n");
const retryable = (input: unknown) => input === 503;

it("preserves the concrete request apart from opting into tracing and extending retry", () => {
  const { base, frames } = fixture();
  expect(frames).toHaveLength(3);
  expect(code(base)).toContain("const get = Effect.fnUntraced(function* (url: string) {");
  expect(code(base)).not.toContain("withSpan");
  for (const [index, frame] of frames.entries()) {
    expect(frame.filename).toBe(base.filename);
    expect(frame.lines.filter(({ id }) => base.lines.some((line) => line.id === id))).toEqual(
      base.lines.filter(({ id }) => id !== "effect-start" && (index === 0 || id !== "retry")),
    );
    expect(code(frame)).toContain('const get = Effect.fn("get")(function* (url: string) {');
    expect(code(frame)).toContain("Schedule.upTo({ times: 3 })");
    expect(code(frame)).toContain('const request = get("/api/products").pipe(');
    expect(code(frame)).not.toMatch(/traceProducts|logProductRetries|fnUntraced|<A, E, R>/);
    expect(code(frame)).not.toContain("annotateLogs");
    expect(new Set(frame.lines.map(({ id }) => id)).size).toBe(frame.lines.length);
    expect(frame.explanation).toBe(frame.prose?.at(-1)?.text);
  }
});

it("adds one whole-operation span after retry, then observes the filtered schedule", () => {
  const { base, frames } = fixture();
  const [attempt, traced, observed] = frames;
  if (!attempt || !traced || !observed) {
    throw new Error("Missing telemetry frames");
  }
  const originalRetry = base.lines.find(({ id }) => id === "retry");
  expect(attempt.lines.find(({ id }) => id === "retry")).toEqual(originalRetry);
  expect(code(attempt)).not.toContain("withSpan");
  expect(code(attempt)).not.toContain("observedPolicy");
  expect(attempt.focus).toEqual(["effect-telemetry-get-start"]);
  expect(code(traced)).toContain(`${originalRetry?.text},\n  Effect.withSpan("products.get")`);
  expect(traced.focus).toEqual(["effect-telemetry-span"]);
  expect(code(traced)).not.toContain("observedPolicy");
  expect(code(observed)).toContain(
    '  Effect.retry(observedPolicy),\n  Effect.withSpan("products.get")',
  );
  expect(code(observed)).not.toContain("while: retryable");
  expect(code(observed)).toContain(
    "const observedPolicy = retryPolicy.pipe(\n" +
      "  Schedule.while(({ input }) => retryable(input)),\n" +
      "  Schedule.tap(({ attempt, duration }) =>",
  );
  expect(code(observed).indexOf("const observedPolicy")).toBeGreaterThan(
    code(observed).indexOf("Schedule.upTo({ times: 3 })"),
  );
  expect(code(observed).indexOf("const observedPolicy")).toBeLessThan(
    code(observed).indexOf("const request"),
  );
  expect(observed.focus).toContain("effect-telemetry-observed-retry");
  expect(observed.focus).not.toContain("effect-start");
  expect(observed.focus).not.toContain("effect-telemetry-get-start");
  expect(observed.focus).not.toContain("effect-telemetry-span");
  expect(observed.prose?.slice(0, traced.prose?.length)).toEqual(traced.prose);
  expect(traced.prose?.slice(0, attempt.prose?.length)).toEqual(attempt.prose);
});

it("compiles the concrete progression and resolves every prose reference to a compiler hover", async () => {
  const { base, frames } = fixture();
  const walkthrough = await compile(
    "Concrete Effect telemetry",
    [base, ...frames],
    effectRetryTelemetryHoverSymbols,
  );
  expect(walkthrough.frames).toHaveLength(4);
  for (const frame of walkthrough.frames.slice(1)) {
    expect(frame.references?.length).toBeGreaterThan(0);
    for (const reference of frame.references ?? []) {
      const separator = reference.key.lastIndexOf(":");
      const lineId = reference.key.slice(0, separator);
      const tokenIndex = Number(reference.key.slice(separator + 1));
      const token = frame.lines.find(({ id }) => id === lineId)?.tokens[tokenIndex];
      expect(token?.hover).toBeTruthy();
      expect(token?.hover).not.toBe("any");
    }
  }
});

function observeRetries(status: number) {
  return Effect.gen(function* () {
    const messages: Array<unknown> = [];
    const spans: Array<Tracer.NativeSpan> = [];
    const tracer = Tracer.make({
      span(options) {
        const span = new Tracer.NativeSpan(options);
        spans.push(span);
        return span;
      },
    });
    const logger = Logger.make(({ message }) => messages.push(message));
    let attempts = 0;
    const get = Effect.fn("get")(function* () {
      attempts++;
      return yield* Effect.fail(status);
    });
    const retryPolicy = Schedule.recurs(3);
    const observedPolicy = retryPolicy.pipe(
      Schedule.while(({ input }) => retryable(input)),
      Schedule.tap(({ attempt, duration }) =>
        Effect.logDebug("products.retry_scheduled", {
          retryNumber: attempt,
          delayMs: Duration.toMillis(duration),
        }),
      ),
    );
    const exit = yield* get().pipe(
      Effect.retry(observedPolicy),
      Effect.withSpan("products.get"),
      Effect.provideService(Tracer.Tracer, tracer),
      Effect.provideService(References.MinimumLogLevel, "Debug"),
      Effect.provide(Logger.layer([logger])),
      Effect.exit,
    );
    return { messages, spans, attempts, exit };
  });
}

it.effect("logs three scheduled retries as structured messages under one parent span", () =>
  Effect.gen(function* () {
    const { messages, spans, attempts, exit } = yield* observeRetries(503);
    expect(attempts).toBe(4);
    expect(Exit.isFailure(exit)).toBe(true);
    expect(messages).toEqual([
      ["products.retry_scheduled", { retryNumber: 1, delayMs: 0 }],
      ["products.retry_scheduled", { retryNumber: 2, delayMs: 0 }],
      ["products.retry_scheduled", { retryNumber: 3, delayMs: 0 }],
    ]);
    const parent = spans.find(({ name }) => name === "products.get");
    expect(parent?.status).toMatchObject({ _tag: "Ended", exit });
    const attemptsSpans = spans.filter(({ name }) => name === "get");
    expect(attemptsSpans).toHaveLength(4);
    for (const span of attemptsSpans) {
      expect(span.parent).toMatchObject({ _tag: "Some", value: { spanId: parent?.spanId } });
      expect(span.status).toMatchObject({ _tag: "Ended" });
    }
  }),
);

it.effect("does not log or retry failures rejected before Schedule.tap", () =>
  Effect.gen(function* () {
    const { messages, spans, attempts, exit } = yield* observeRetries(404);
    expect(attempts).toBe(1);
    expect(messages).toEqual([]);
    expect(spans.map(({ name }) => name)).toEqual(["products.get", "get"]);
    expect(Exit.isFailure(exit)).toBe(true);
  }),
);
