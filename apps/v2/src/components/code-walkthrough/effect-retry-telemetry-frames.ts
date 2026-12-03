import type { SourceFrame } from "./compile";
import exampleSource from "./effect-retry-telemetry.ts?raw";

const lines = exampleSource
  .trimEnd()
  .split("\n")
  .map((text, index) => ({ id: `effect-telemetry-${index}`, text }));
const loggingStart = lines.findIndex(({ text }) =>
  text.startsWith("export function logProductRetries"),
);
const spanProse = {
  id: "effect-telemetry-span",
  text: "A span is a timed record of an operation. Pass the retried request to traceProducts. Effect.withSpan names this record products.get and closes it when the request succeeds, fails or is interrupted.",
};
const retryProse = {
  id: "effect-telemetry-retries",
  text: "Schedule.while checks which errors to retry before Schedule.tap logs them. The fields come from the schedule: attempt counts retries from 1, and duration is the planned wait. Effect.retry uses that schedule to run the request.",
};
const configurationProse = {
  id: "effect-telemetry-configuration",
  text: "Both examples still need telemetry configured in the app. Enable debug logs to see these retry messages. Effect keeps the original error for tracing, so the app's exporter still needs to remove private data.",
};
const focus = (prefixes: ReadonlyArray<string>) =>
  lines
    .filter(({ text }) => prefixes.some((prefix) => text.trim().startsWith(prefix)))
    .map(({ id }) => id);

export const effectRetryTelemetryHoverSymbols = [
  "traceProducts",
  "logProductRetries",
  "operation",
  "shouldRetry",
  "retryPolicy",
  "observedPolicy",
  "retry",
  "withSpan",
  "tap",
  "logDebug",
  "annotateLogs",
  "attempt",
  "duration",
  "toMillis",
];

export const effectRetryTelemetryFrames: ReadonlyArray<SourceFrame> = [
  {
    title: "Trace the whole retried operation",
    filename: "effect/retry-telemetry.ts",
    group: "effect-telemetry",
    prose: [spanProse],
    explanation: spanProse.text,
    implication: configurationProse.text,
    docs: [
      {
        label: "Effect.withSpan",
        href: "https://effect.website/docs/v4/api/effect/Effect/#withSpan",
      },
    ],
    lines: lines.slice(0, loggingStart - 1),
    focus: focus(["Effect.withSpan", "attributes:"]),
  },
  {
    title: "Observe scheduled retries separately",
    filename: "effect/retry-telemetry.ts",
    group: "effect-telemetry",
    prose: [spanProse, retryProse],
    explanation: retryProse.text,
    implication: configurationProse.text,
    docs: [
      {
        label: "Schedule.while",
        href: "https://effect.website/docs/v4/api/effect/Schedule/#while",
      },
      { label: "Schedule.tap", href: "https://effect.website/docs/v4/api/effect/Schedule/#tap" },
      { label: "Effect.retry", href: "https://effect.website/docs/v4/api/effect/Effect/#retry" },
      {
        label: "Effect.logDebug",
        href: "https://effect.website/docs/v4/api/effect/Effect/#logDebug",
      },
      {
        label: "Effect.annotateLogs",
        href: "https://effect.website/docs/v4/api/effect/Effect/#annotateLogs",
      },
    ],
    lines,
    focus: focus([
      "Schedule.while",
      "Schedule.tap",
      "Effect.logDebug",
      "Effect.annotateLogs",
      "retryNumber:",
      "delayMs:",
      "return traceProducts",
    ]),
  },
];
