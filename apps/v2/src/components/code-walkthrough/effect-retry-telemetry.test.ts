import { expect, it } from "@effect/vitest";
import {
  Cause,
  Deferred,
  Effect,
  Exit,
  Fiber,
  Logger,
  References,
  Schedule,
  Schema,
  Tracer,
} from "effect";
import { compile } from "./compile";
import { effectRetryTelemetryHoverSymbols } from "./effect-retry-telemetry-frames";
import { day01Frames } from "./day-01";
import { logProductRetries, traceProducts } from "./effect-retry-telemetry";

const RetryLogFields = Schema.Struct({
  operation: Schema.String,
  retryNumber: Schema.Int,
  delayMs: Schema.Number,
});

function recording() {
  const spans: Array<Tracer.NativeSpan> = [];
  const logs: Array<{
    readonly message: unknown;
    readonly annotations: typeof RetryLogFields.Type;
    readonly cause: Cause.Cause<unknown>;
  }> = [];
  const tracer = Tracer.make({
    span(options) {
      const span = new Tracer.NativeSpan(options);
      spans.push(span);
      return span;
    },
  });
  const logger = Logger.make((options) => {
    logs.push({
      message: options.message,
      annotations: Schema.decodeUnknownSync(RetryLogFields)(
        options.fiber.getRef(References.CurrentLogAnnotations),
      ),
      cause: options.cause,
    });
  });
  const provide = <A, E, R>(operation: Effect.Effect<A, E, R>) =>
    operation.pipe(
      Effect.provideService(Tracer.Tracer, tracer),
      Effect.provideService(References.MinimumLogLevel, "Debug"),
      Effect.provide(Logger.layer([logger])),
    );
  return { spans, logs, provide };
}

it.effect("ends one successful operation span after two scheduled retries", () =>
  Effect.gen(function* () {
    const captured = recording();
    let attempts = 0;
    const operation = Effect.suspend(() => {
      attempts += 1;
      return attempts < 3 ? Effect.fail("Unavailable") : Effect.succeed("products");
    });
    const result = yield* logProductRetries(operation, Schedule.recurs(3), () => true).pipe(
      captured.provide,
    );
    expect(result).toBe("products");
    expect(attempts).toBe(3);
    expect(captured.spans).toHaveLength(1);
    const span = captured.spans[0];
    expect(span?.name).toBe("products.get");
    expect(span?.status).toMatchObject({
      _tag: "Ended",
      exit: { _tag: "Success", value: "products" },
    });
    expect([...(span?.attributes ?? [])]).toEqual([["http.request.method", "GET"]]);
    expect(captured.logs.map(({ annotations }) => annotations)).toEqual([
      { operation: "products.get", retryNumber: 1, delayMs: 0 },
      { operation: "products.get", retryNumber: 2, delayMs: 0 },
    ]);
    for (const log of captured.logs) {
      expect(log.message).toEqual(["products.retry_scheduled"]);
      expect(log.cause.reasons).toEqual([]);
    }
  }),
);

it.effect("ends one failed span without logging the exhausted attempt as another retry", () =>
  Effect.gen(function* () {
    const captured = recording();
    const failure = { _tag: "Unavailable", privatePayload: "synthetic-do-not-log" };
    let attempts = 0;
    const operation = Effect.suspend(() => {
      attempts += 1;
      return Effect.fail(failure);
    });
    const exit = yield* logProductRetries(operation, Schedule.recurs(2), () => true).pipe(
      captured.provide,
      Effect.exit,
    );
    expect(Exit.isFailure(exit)).toBe(true);
    if (Exit.isFailure(exit)) {
      expect(exit.cause.reasons).toHaveLength(1);
      expect(exit.cause.reasons[0]).toMatchObject({ _tag: "Fail", error: failure });
    }
    expect(attempts).toBe(3);
    expect(captured.logs).toHaveLength(2);
    expect(captured.spans).toHaveLength(1);
    expect(captured.spans[0]?.status).toMatchObject({ _tag: "Ended", exit });
    expect(JSON.stringify(captured.logs)).not.toContain("synthetic-do-not-log");
    const status = captured.spans[0]?.status;
    if (status?._tag === "Ended" && Exit.isFailure(status.exit)) {
      expect(status.exit.cause.reasons[0]).toMatchObject({ _tag: "Fail", error: failure });
    }
  }),
);

it.effect("ends the operation span on interruption without retrying it", () =>
  Effect.gen(function* () {
    const captured = recording();
    const started = yield* Deferred.make<void>();
    const operation = Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never));
    const fiber = yield* traceProducts(operation).pipe(captured.provide, Effect.forkScoped);
    yield* Deferred.await(started);
    yield* Fiber.interrupt(fiber);
    const exit = yield* Fiber.await(fiber);
    expect(Exit.isFailure(exit)).toBe(true);
    if (Exit.isFailure(exit)) {
      expect(Cause.hasInterrupts(exit.cause)).toBe(true);
    }
    expect(captured.spans).toHaveLength(1);
    expect(captured.spans[0]?.status).toMatchObject({ _tag: "Ended", exit });
    expect(captured.logs).toHaveLength(0);
  }),
);

it.effect("does not turn a defect into retry events", () =>
  Effect.gen(function* () {
    const captured = recording();
    const exit = yield* logProductRetries(
      Effect.die("defect"),
      Schedule.recurs(3),
      () => true,
    ).pipe(captured.provide, Effect.exit);
    expect(Exit.isFailure(exit)).toBe(true);
    if (Exit.isFailure(exit)) {
      expect(exit.cause.reasons[0]).toMatchObject({ _tag: "Die", defect: "defect" });
    }
    expect(captured.spans).toHaveLength(1);
    expect(captured.spans[0]?.status).toMatchObject({ _tag: "Ended", exit });
    expect(captured.logs).toHaveLength(0);
  }),
);

it.effect("keeps the caller's error filter when adding tracing and retry logs", () =>
  Effect.gen(function* () {
    const captured = recording();
    let attempts = 0;
    const operation = Effect.suspend(() => {
      attempts++;
      return Effect.fail(404);
    });
    const exit = yield* logProductRetries(
      operation,
      Schedule.recurs(3),
      (status) => status === 503,
    ).pipe(captured.provide, Effect.exit);
    expect(Exit.isFailure(exit)).toBe(true);
    expect(attempts).toBe(1);
    expect(captured.logs).toHaveLength(0);
    expect(captured.spans).toHaveLength(1);
    expect(captured.spans[0]?.status).toMatchObject({ _tag: "Ended", exit });
  }),
);

it("compiles the concrete telemetry snapshots against the installed Effect APIs", async () => {
  const walkthrough = await compile(
    "Effect retry telemetry",
    day01Frames.filter((frame) => frame.group === "effect-telemetry"),
    effectRetryTelemetryHoverSymbols,
  );
  expect(walkthrough.frames).toHaveLength(3);
  for (const frame of walkthrough.frames) {
    expect(
      frame.lines.flatMap(({ tokens }) => tokens).some(({ hover }) => hover?.includes("Effect<")),
    ).toBe(true);
  }
});
