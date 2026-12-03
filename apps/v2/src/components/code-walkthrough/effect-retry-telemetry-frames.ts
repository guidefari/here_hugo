import type { SourceFrame, SourceLine } from "./compile";

const line = (id: string, text: string): SourceLine => ({ id, text });
const spanLines = [line("effect-telemetry-span", '  Effect.withSpan("products.get")')];
const observationLines = [
  line("effect-telemetry-observed-policy", "const observedPolicy = retryPolicy.pipe("),
  line("effect-telemetry-filter", "  Schedule.while(({ input }) => retryable(input)),"),
  line("effect-telemetry-tap", "  Schedule.tap(({ attempt, duration }) =>"),
  line("effect-telemetry-log", '    Effect.logDebug("products.retry_scheduled", {'),
  line("effect-telemetry-retry-number", "      retryNumber: attempt,"),
  line("effect-telemetry-delay", "      delayMs: Duration.toMillis(duration)"),
  line("effect-telemetry-log-end", "    })"),
  line("effect-telemetry-tap-end", "  )"),
  line("effect-telemetry-observed-policy-end", ")"),
  line("effect-telemetry-call-space", ""),
];
const tracingProse = {
  id: "effect-telemetry-opt-in",
  text: "Switch from `Effect.fnUntraced` to named `Effect.fn` to give each request attempt a span. The fetch and retry behaviour stays the same.",
};
const spanProse = {
  id: "effect-telemetry-span",
  text: "Add `Effect.withSpan` after `Effect.retry` to wrap all attempts and their waits in one `products.get` parent span.",
};
const retryProse = {
  id: "effect-telemetry-retries",
  text: "Keep `retryPolicy` and add `Schedule.while` before `Schedule.tap`: failures rejected by `retryable` must not produce retry logs. Pass `observedPolicy` to `Effect.retry` so this schedule now owns the error filter too.",
};
const fieldsProse = {
  id: "effect-telemetry-fields",
  text: "`Effect.logDebug` records each scheduled retry with structured fields: `attempt` is the retry number starting at 1, and `duration` is the planned wait. `Duration.toMillis` expresses that wait in milliseconds. The original three-retry limit still applies.",
};
const configuration =
  "Configure tracing and logging in the app, and enable debug logs to see these events. Failed spans keep the original error, so redact private data in the exporter before sending it.";
const tracingReferences = [{ text: "Effect.fn", line: "effect-telemetry-get-start", symbol: "fn" }];
const spanReferences = [
  ...tracingReferences,
  { text: "Effect.withSpan", line: "effect-telemetry-span", symbol: "withSpan" },
];
const api = (module: string, symbol: string) => ({
  label: `${module}.${symbol}`,
  href: `https://effect.website/docs/v4/api/effect/${module}/#${symbol}`,
});

export const effectRetryTelemetryHoverSymbols = [
  "retryPolicy",
  "retryable",
  "observedPolicy",
  "retry",
  "withSpan",
  "fn",
  "get",
  "while",
  "tap",
  "logDebug",
  "input",
  "attempt",
  "duration",
  "toMillis",
];

export function makeEffectRetryTelemetryFrames(
  baseLines: ReadonlyArray<SourceLine>,
): ReadonlyArray<SourceFrame> {
  const attemptLines = baseLines.map((sourceLine) => {
    if (sourceLine.id === "effect-start") {
      return line(
        "effect-telemetry-get-start",
        'const get = Effect.fn("get")(function* (url: string) {',
      );
    }
    return sourceLine;
  });
  const tracedLines = attemptLines.flatMap((sourceLine) => {
    if (sourceLine.id === "retry") {
      return [line("effect-telemetry-retry", `${sourceLine.text},`), ...spanLines];
    }
    return [sourceLine];
  });
  const observedLines = tracedLines.flatMap((sourceLine) => {
    if (sourceLine.id === "call") {
      return [...observationLines, sourceLine];
    }
    if (sourceLine.id === "effect-telemetry-retry") {
      return [line("effect-telemetry-observed-retry", "  Effect.retry(observedPolicy),")];
    }
    return [sourceLine];
  });

  return [
    {
      title: "Opt into tracing",
      filename: "demo/main.ts",
      group: "effect-telemetry",
      prose: [tracingProse],
      explanation: tracingProse.text,
      implication: configuration,
      docs: [api("Effect", "fn")],
      references: tracingReferences,
      lines: attemptLines,
      focus: ["effect-telemetry-get-start"],
    },
    {
      title: "Trace the whole retried operation",
      filename: "demo/main.ts",
      group: "effect-telemetry",
      prose: [tracingProse, spanProse],
      explanation: spanProse.text,
      implication: configuration,
      docs: [api("Effect", "fn"), api("Effect", "withSpan")],
      references: [
        ...spanReferences,
        { text: "Effect.retry", line: "effect-telemetry-retry", symbol: "retry" },
      ],
      lines: tracedLines,
      focus: spanLines.map(({ id }) => id),
    },
    {
      title: "Observe scheduled retries separately",
      filename: "demo/main.ts",
      group: "effect-telemetry",
      prose: [tracingProse, spanProse, retryProse, fieldsProse],
      explanation: fieldsProse.text,
      implication: configuration,
      docs: [
        api("Schedule", "while"),
        api("Schedule", "tap"),
        api("Effect", "retry"),
        api("Effect", "logDebug"),
      ],
      references: [
        ...spanReferences,
        { text: "retryPolicy", line: "effect-telemetry-observed-policy", symbol: "retryPolicy" },
        { text: "Schedule.while", line: "effect-telemetry-filter", symbol: "while" },
        { text: "Schedule.tap", line: "effect-telemetry-tap", symbol: "tap" },
        { text: "retryable", line: "effect-telemetry-filter", symbol: "retryable" },
        {
          text: "observedPolicy",
          line: "effect-telemetry-observed-retry",
          symbol: "observedPolicy",
        },
        { text: "Effect.retry", line: "effect-telemetry-observed-retry", symbol: "retry" },
        { text: "Effect.logDebug", line: "effect-telemetry-log", symbol: "logDebug" },
        { text: "attempt", line: "effect-telemetry-tap", symbol: "attempt" },
        { text: "duration", line: "effect-telemetry-tap", symbol: "duration" },
        { text: "Duration.toMillis", line: "effect-telemetry-delay", symbol: "toMillis" },
      ],
      lines: observedLines,
      focus: [
        ...observationLines.flatMap(({ id, text }) => (text !== "" ? [id] : [])),
        "effect-telemetry-observed-retry",
      ],
    },
  ];
}
