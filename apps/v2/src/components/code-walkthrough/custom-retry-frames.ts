import type { SourceFrame, SourceLine } from "./compile";
import exampleSource from "./custom-retry-example.ts?raw";

const line = (id: string, text: string): SourceLine => ({ id: `custom-${id}`, text });
const helperLines = exampleSource
  .trimEnd()
  .split("\n")
  .map((text, index) => line(`api-${index}`, text));
const signatureIndex = helperLines.findIndex(({ text }) =>
  text.startsWith("export async function withRetry"),
);
const options = helperLines.slice(0, signatureIndex - 1);
const helperFocus = (prefixes: ReadonlyArray<string>) =>
  helperLines
    .filter(({ text }) => prefixes.some((prefix) => text.trim().startsWith(prefix)))
    .map(({ id }) => id);
const get = [
  line("get", "async function get(url: string): Promise<Response> {"),
  line(
    "fetch",
    '  const response = await fetch(url, { method: "GET" }).catch((cause: unknown) => {',
  ),
  line("network", '    throw new NetworkError("Fetch failed", { cause })'),
  line("fetch-end", "  })"),
  line("http", "  if (!response.ok) throw new HttpError(response.status)"),
  line("return", "  return response"),
  line("get-end", "}"),
];
const budgetProse = {
  id: "custom-retry-options",
  text: "The retry count is hardcoded in getWithRetry. Move it into RetryOptions so callers can choose. Here, retries: 3 means three retries after the initial attempt. Another API might count all attempts instead, so the name and meaning need to be clear.",
};
const predicateProse = {
  id: "custom-retry-predicate",
  text: "shouldRetry lets each caller decide which errors deserve another attempt. Its input is unknown because an operation can throw any value. Returning false must leave the loop and pass that error back to the caller.",
};
const timingProse = {
  id: "custom-retry-timing",
  text: "The delay callback needs a contract too: retryIndex starts at zero, and the returned number is milliseconds. Callers can choose fixed delays, backoff or jitter. This helper expects finite, non-negative delays; it does not validate them.",
};
const implementationProse = {
  id: "custom-retry-implementation",
  text: "withRetry takes a function that starts an attempt. Passing an already-created promise would keep waiting on the same request. The generic A carries the operation's success type through the helper. The loop now reads the caller's retry count, error predicate and delay callback.",
};
const callerProse = {
  id: "custom-retry-caller",
  text: "This caller supplies our GET, retryable and full jitter. JSON parsing stays after withRetry, so a bad body doesn't send another request. We'd still have to add cancellation, timeouts and Retry-After handling if the app needed them. Repeating a write can charge someone twice; that needs an idempotency strategy.",
};
const blank = line("blank", "");

export const customRetryFrames: ReadonlyArray<SourceFrame> = [
  {
    title: "Name the configurable retry options",
    filename: "plain/with-retry.ts",
    group: "custom-retry",
    prose: [budgetProse],
    explanation: budgetProse.text,
    implication: "",
    lines: options.filter(
      ({ text }) => !text.includes("readonly shouldRetry") && !text.includes("readonly delay"),
    ),
    focus: helperFocus(["readonly retries"]),
  },
  {
    title: "Choose which errors to retry",
    filename: "plain/with-retry.ts",
    group: "custom-retry",
    prose: [budgetProse, predicateProse],
    explanation: predicateProse.text,
    implication: "",
    lines: options.filter(({ text }) => !text.includes("readonly delay")),
    focus: helperFocus(["readonly shouldRetry"]),
  },
  {
    title: "Choose the delay callback",
    filename: "plain/with-retry.ts",
    group: "custom-retry",
    prose: [budgetProse, predicateProse, timingProse],
    explanation: timingProse.text,
    implication: "",
    lines: options,
    focus: helperFocus(["readonly delay"]),
  },
  {
    title: "Implement the generic retry operation",
    filename: "plain/with-retry.ts",
    group: "custom-retry",
    prose: [budgetProse, predicateProse, timingProse, implementationProse],
    explanation: implementationProse.text,
    implication: "",
    lines: helperLines,
    focus: helperFocus([
      "export async function withRetry",
      "operation:",
      "): Promise<A>",
      "return await operation",
      "if (retryIndex",
      "const delay",
    ]),
  },
  {
    title: "Choose GET and full jitter at the caller",
    filename: "plain/main.ts",
    group: "custom-retry",
    prose: [budgetProse, predicateProse, timingProse, implementationProse, callerProse],
    explanation: callerProse.text,
    implication: "",
    lines: [
      line("imports", 'import { NetworkError, HttpError, retryable } from "../shared/errors"'),
      blank,
      ...helperLines,
      line("get-space", ""),
      ...get,
      line("caller-space", ""),
      line("caller", "const response = await withRetry("),
      line("get-call", '  () => get("/api/products"),'),
      line("caller-options", "  {"),
      line("retries", "    retries: 3,"),
      line("should-retry", "    shouldRetry: retryable,"),
      line("jitter", "    delay: (retryIndex) => Math.random() * 250 * 2 ** retryIndex"),
      line("caller-options-end", "  }"),
      line("caller-end", ")"),
      line("json", "const products = await response.json()"),
    ],
    focus: [
      "custom-get-call",
      "custom-retries",
      "custom-should-retry",
      "custom-jitter",
      "custom-json",
    ],
  },
];
