import type { SourceFrame, SourceLine } from "./compile";
import retrySource from "./custom-retry-example.ts?raw";
import telemetrySource from "./retry-telemetry-example.ts?raw";

const sourceLines = (source: string, prefix: string): ReadonlyArray<SourceLine> =>
  source
    .trimEnd()
    .split("\n")
    .map((text, index) => ({ id: `${prefix}-${index}`, text }));
const helperLines = sourceLines(retrySource, "telemetry-helper");
const operationLines = sourceLines(telemetrySource, "telemetry-operation").filter(
  ({ text }) => !text.includes('from "./custom-retry-example"'),
);
const tracingProse = {
  id: "retry-telemetry-operation",
  text: "A span records how long a request took and how it ended. Start one around withRetry, mark it as failed if the request throws, and close it in finally. Rethrow the same error so tracing doesn't change what the caller receives.",
};
const eventsProse = {
  id: "retry-telemetry-events",
  text: "Wrap the operation to count actual attempts. Wrap delay to record each scheduled retry and its wait. The span's final status describes the whole request.",
};
const safetyProse = {
  id: "retry-telemetry-safety",
  text: "The caller supplies a configured tracer. This example records counts and delays, not error messages or URLs.",
};
const lines = [
  ...operationLines.filter(({ text }) => text.startsWith("import ")),
  { id: "telemetry-import-space", text: "" },
  ...helperLines,
  { id: "telemetry-blank", text: "" },
  ...operationLines.filter(({ text }) => !text.startsWith("import ")),
];
const focus = (parts: ReadonlyArray<string>) =>
  operationLines
    .filter(({ text }) => parts.some((part) => text.includes(part)))
    .map(({ id }) => id);

export const retryTelemetryFrames: ReadonlyArray<SourceFrame> = [
  {
    title: "Trace the request",
    filename: "plain/retry-telemetry.ts",
    group: "retry-telemetry",
    explanation: tracingProse.text,
    implication: safetyProse.text,
    prose: [tracingProse],
    lines,
    docs: [
      {
        label: "OpenTelemetry spans",
        href: "https://opentelemetry.io/docs/languages/js/instrumentation/#create-spans",
      },
    ],
    focus: focus(["startActiveSpan", "span.setStatus", "throw error", "span.end"]),
  },
  {
    title: "Record attempts and scheduled retries",
    filename: "plain/retry-telemetry.ts",
    group: "retry-telemetry",
    explanation: eventsProse.text,
    implication:
      "the point I'm trying to make is, a pretty basic thing, a light version of a production hardened fetch can get ugly very quickly",
    prose: [tracingProse, eventsProse],
    lines,
    docs: [
      {
        label: "Span events",
        href: "https://opentelemetry.io/docs/languages/js/instrumentation/#span-events",
      },
    ],
    focus: focus(["span.addEvent", '"retry.count"', '"retry.delay_ms"']),
  },
];
