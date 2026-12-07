import type { SourceFrame, SourceLine } from "./compile";
import { SHARED_SOURCE } from "./hover-types";
import {
  makeEffectRetryTelemetryFrames,
  effectRetryTelemetryHoverSymbols,
} from "./effect-retry-telemetry-frames";
import { retryTelemetryFrames } from "./retry-telemetry-frames";
import { customRetryFrames } from "./custom-retry-frames";
import { effectFetchFrames } from "./effect-fetch-frames";
import { inSection } from "./navigation";

const line = (id: string, text: string): SourceLine => ({ id, text });

const plainStart = line(
  "plain-start",
  "async function getWithRetry(url: string): Promise<Response> {",
);
const getStart = line("get-start", "async function get(url: string): Promise<Response> {");
const plainEnd = line("plain-end", "}");
const bareFetch = line("bare-fetch", "  return await fetch(url)");
const checkedFetch = line("checked-fetch", "  const response = await fetch(url)");
const checkedResponse = [
  line("classified-http", "  if (!response.ok) throw new HttpError(response.status)"),
  line("classified-return", "  return response"),
];
const fetchLines = [
  line("fetch-start", "      const response = await fetch(url).catch((cause: unknown) => {"),
  line("network-error", '        throw new NetworkError("Fetch failed", { cause })'),
  line("fetch-end", "      })"),
  line("http-error", "      if (!response.ok) throw new HttpError(response.status)"),
  line("plain-return", "      return response"),
];
const loopStart = [
  plainStart,
  line("loop", "  for (let attempt = 0; ; attempt++) {"),
  line("try", "    try {"),
  ...fetchLines,
  line("catch", "    } catch (error) {"),
];
const filter = line("filter", "      if (!retryable(error)) throw error");
const limit = line("stop", "      if (attempt === 3) throw error");
const loopEnd = [line("catch-end", "    }"), line("loop-end", "  }"), plainEnd];
const delay = [
  line("delay", "      const delay = Math.random() * 250 * 2 ** attempt"),
  line("sleep", "      await new Promise((resolve) => setTimeout(resolve, delay))"),
];
const effectGet = [
  line("effect-start", "const get = Effect.fnUntraced(function* (url: string) {"),
  line("effect-promise", "  const response = yield* Effect.tryPromise({"),
  line("effect-fetch", "    try: (signal) => fetch(url, { signal }),"),
  line("effect-network", '    catch: (cause) => new NetworkError("Fetch failed", { cause })'),
  line("effect-promise-end", "  })"),
  line(
    "effect-http",
    "  if (!response.ok) return yield* Effect.fail(new HttpError(response.status))",
  ),
  line("effect-return", "  return response"),
  line("effect-end", "})"),
];
const policyEnd = line("policy-end", ")");
const policy = [
  line("policy", 'const retryPolicy = Schedule.exponential("250 millis").pipe('),
  line("jitter", "  Schedule.modifyDelay(({ duration }) =>"),
  line("random", "    Random.nextBetween(0, Duration.toMillis(duration))"),
  line("jitter-end", "  ),"),
  line("limit", "  Schedule.upTo({ times: 3 })"),
  policyEnd,
];
const call = [
  line("call", 'const request = get("/api/products").pipe('),
  line("retry", "  Effect.retry({ schedule: retryPolicy, while: retryable })"),
  line("call-end", ")"),
];
const effectImport = line(
  "effect-import",
  'import { Duration, Effect, Random, Schedule } from "effect"',
);
const errorsImport = line(
  "errors-import",
  'import { NetworkError, HttpError } from "../shared/errors"',
);
const httpErrorImport = line("http-error-import", 'import { HttpError } from "../shared/errors"');
const retryErrorsImport = line(
  "retry-errors-import",
  'import { NetworkError, HttpError, retryable } from "../shared/errors"',
);
const blank = line("blank", "");
const fetchProse = {
  id: "plain-fetch-response",
  text: "Awaiting fetch gives us a Response even when the server returns a 503.",
};
const statusProse = {
  id: "plain-fetch-status",
  text: "response.ok is true for statuses from 200 to 299. Throw HttpError with the status when it is false; otherwise, return the response.",
};
const connectionProse = {
  id: "plain-fetch-connection",
  text: "If the connection drops, awaiting fetch throws. catch wraps that error in NetworkError and keeps the original error as cause. The HTTP status check stays outside this catch.",
};
const loopProse = {
  id: "plain-retry-loop",
  text: "Put the request in a loop. A failure reaches catch, then the loop tries again. There is no retry limit or delay yet.",
};
const filterProse = {
  id: "plain-retry-filter",
  text: "retryable returns true for network errors and HTTP 502, 503, or 504. Throw the other failures back to the caller.",
};
const budgetProse = {
  id: "plain-retry-budget",
  text: "attempt starts at zero for the initial request. At attempt === 3, rethrow instead of retrying: three retries means at most four total attempts. This bounded intermediate version still has no delay.",
};
const delayProse = {
  id: "plain-retry-delay",
  text: "For full jitter, multiply the backoff delay by Math.random(): below 250ms for the first retry, then 500ms, then 1s. Wait for that timer before starting the next attempt.",
};
const sharedLines = SHARED_SOURCE.trimEnd()
  .split("\n")
  .map((text, index) => line(`shared-${index}`, text));
const backoffProse = {
  id: "retry-policy-backoff",
  text: 'Schedule.exponential("250 millis") starts the delay at 250ms and doubles it each time: 500ms, 1s, then 2s. The schedule describes retry timing; it does not make a request.',
};
const jitterProse = {
  id: "retry-policy-jitter",
  text: "Pick a random wait below the current delay. For 250ms, that could be 100ms. `Duration.toMillis` converts the delay to milliseconds; `Random.nextBetween` picks a number from zero up to that limit.",
};
const limitProse = {
  id: "retry-policy-limit",
  text: "Schedule.upTo({ times: 3 }) caps the schedule at three retries, giving at most four attempts including the initial request. pipe applies modifyDelay, then upTo. The three retry delays are below 250ms, 500ms, and 1s.",
};
const api = (module: string, symbol: string) => ({
  label: `${module}.${symbol}`,
  href: `https://effect.website/docs/v4/api/effect/${module}/#${symbol}`,
});

export const day01HoverSymbols = [
  ...effectRetryTelemetryHoverSymbols,
  "getWithRetry",
  "response",
  "retryable",
  "delay",
  "get",
  "tryPromise",
  "fnUntraced",
  "fetch",
  "ok",
  "fail",
  "retryPolicy",
  "retry",
  "request",
  "NetworkError",
  "HttpError",
  "exponential",
  "modifyDelay",
  "nextBetween",
  "toMillis",
  "upTo",
  "RetryOptions",
  "withRetry",
];

const composedLines = [
  effectImport,
  retryErrorsImport,
  blank,
  ...effectGet,
  line("policy-space", ""),
  ...policy,
  line("call-space", ""),
  ...call,
];
const effectRetryTelemetryFrames = makeEffectRetryTelemetryFrames(composedLines);
const tracedGet = effectGet.map((sourceLine) =>
  sourceLine.id === "effect-start"
    ? line("effect-telemetry-get-start", 'const get = Effect.fn("get")(function* (url: string) {')
    : sourceLine,
);

const day01Steps: ReadonlyArray<SourceFrame> = [
  {
    section: "The problem",
    title: "Define the shared failures",
    filename: "shared/errors.ts",
    explanation:
      "NetworkError wraps errors thrown while awaiting fetch, such as a lost connection. HttpError carries the status when the server responds with an HTTP error.",
    implication: "retryable returns true for network failures and HTTP 502, 503, or 504 only.",
    lines: sharedLines,
    focus: sharedLines
      .filter(({ text }) =>
        [
          "export class NetworkError extends Error {}",
          "export class HttpError extends Error {",
          "export const retryable = (cause: unknown): boolean =>",
          "cause instanceof NetworkError ||",
          "(cause instanceof HttpError && [502, 503, 504].includes(cause.status))",
        ].includes(text.trim()),
      )
      .map(({ id }) => id),
  },
  {
    section: "Plain TypeScript",
    title: "Regular TypeScript fetch",
    filename: "plain/fetch-with-retry.ts",
    group: "plain-fetch",
    prose: [fetchProse],
    explanation: fetchProse.text,
    implication: "",
    lines: [getStart, bareFetch, plainEnd],
    focus: ["bare-fetch"],
  },
  {
    section: "Plain TypeScript",
    title: "Check the response",
    filename: "plain/fetch-with-retry.ts",
    group: "plain-fetch",
    prose: [fetchProse, statusProse],
    explanation: statusProse.text,
    implication: "",
    lines: [httpErrorImport, blank, getStart, checkedFetch, ...checkedResponse, plainEnd],
    focus: ["http-error-import", "classified-http", "classified-return"],
  },
  {
    section: "Plain TypeScript",
    title: "Handle a failed connection",
    filename: "plain/fetch-with-retry.ts",
    group: "plain-fetch",
    prose: [fetchProse, statusProse, connectionProse],
    explanation: connectionProse.text,
    implication: "",
    lines: [
      errorsImport,
      blank,
      getStart,
      line("classified-fetch", "  const response = await fetch(url).catch((cause: unknown) => {"),
      line("classified-network", '    throw new NetworkError("Fetch failed", { cause })'),
      line("classified-close", "  })"),
      ...checkedResponse,
      plainEnd,
    ],
    focus: ["errors-import", "classified-fetch", "classified-network", "classified-close"],
  },
  {
    section: "Plain TypeScript",
    title: "Wrap the request in a retry loop",
    filename: "plain/fetch-with-retry.ts",
    group: "plain-retry",
    prose: [loopProse],
    explanation: loopProse.text,
    implication: "",
    lines: [errorsImport, blank, ...loopStart, ...loopEnd],
    focus: ["loop", "try", "catch"],
  },
  {
    section: "Plain TypeScript",
    title: "Filter retryable failures",
    filename: "plain/fetch-with-retry.ts",
    group: "plain-retry",
    prose: [loopProse, filterProse],
    explanation: filterProse.text,
    implication: "",
    lines: [retryErrorsImport, blank, ...loopStart, filter, ...loopEnd],
    focus: ["filter"],
  },
  {
    section: "Plain TypeScript",
    title: "Cap the loop at three retries",
    filename: "plain/fetch-with-retry.ts",
    group: "plain-retry",
    prose: [loopProse, filterProse, budgetProse],
    explanation: budgetProse.text,
    implication: "",
    lines: [retryErrorsImport, blank, ...loopStart, filter, limit, ...loopEnd],
    focus: ["stop"],
  },
  {
    section: "Plain TypeScript",
    title: "Space the retries out",
    filename: "plain/fetch-with-retry.ts",
    group: "plain-retry",
    prose: [loopProse, filterProse, budgetProse, delayProse],
    explanation: delayProse.text,
    implication: "",
    lines: [retryErrorsImport, blank, ...loopStart, filter, limit, ...delay, ...loopEnd],
    focus: ["delay", "sleep"],
  },
  ...inSection("Plain TypeScript", customRetryFrames),
  ...inSection("Plain TypeScript", retryTelemetryFrames),
  {
    section: "Effect",
    title: "Now, the Effect way",
    filename: "",
    explanation:
      "That was a lot of plumbing for one GET. Let's replace it with a saner implementation.",
    implication:
      "We'll rebuild the same request one piece at a time. Effect supplies the retry loop, scheduling and span cleanup; we choose which failures to retry, how long to wait and what to record.",
    lines: [],
    focus: [],
  },
  ...inSection("Effect", effectFetchFrames),
  {
    section: "Effect",
    title: "Start the backoff at 250ms",
    filename: "effect/retry-policy.ts",
    group: "retry-policy",
    prose: [backoffProse],
    explanation: backoffProse.text,
    implication: "",
    docs: [api("Schedule", "exponential")],
    lines: [
      effectImport,
      blank,
      line("base-policy", 'const retryPolicy = Schedule.exponential("250 millis")'),
    ],
    focus: ["base-policy"],
  },
  {
    section: "Effect",
    title: "Randomize each delay",
    filename: "effect/retry-policy.ts",
    group: "retry-policy",
    prose: [backoffProse, jitterProse],
    explanation: jitterProse.text,
    implication: "",
    docs: [
      api("Schedule", "modifyDelay"),
      api("Random", "nextBetween"),
      api("Duration", "toMillis"),
    ],
    lines: [effectImport, blank, ...policy.slice(0, 3), line("jitter-close", "  )"), policyEnd],
    focus: ["jitter", "random"],
  },
  {
    section: "Effect",
    title: "Stop after three retries",
    filename: "effect/retry-policy.ts",
    group: "retry-policy",
    prose: [backoffProse, jitterProse, limitProse],
    explanation: limitProse.text,
    implication: "",
    docs: [api("Schedule", "upTo")],
    lines: [effectImport, blank, ...policy],
    focus: ["limit"],
  },
  {
    section: "Effect",
    title: "Compose them at the call site",
    filename: "demo/main.ts",
    explanation:
      "Effect.retry combines the request with our schedule and retryable predicate. JSON parsing stays outside this retried operation.",
    implication: "get still makes a single attempt. The caller decides how it gets retried.",
    docs: [api("Effect", "retry")],
    lines: composedLines,
    focus: ["call", "retry"],
  },
  ...inSection("Effect", effectRetryTelemetryFrames),
  {
    section: "Effect",
    title: "Change one caller, not the request",
    filename: "demo/main.ts",
    explanation:
      "This caller wants one immediate retry. Replace the retry options here; get and other callers keep their behavior. Keep the tracing we just added.",
    implication:
      "Our plain TypeScript wrapper exposed these choices too. Plain TypeScript could also use a retry library. Projects often build or learn local wrappers with different names and defaults; Effect supplies a common retry and schedule API so more time can go to domain and business code.",
    docs: [api("Effect", "retry")],
    references: [{ text: "get", line: "effect-telemetry-get-start", symbol: "get" }],
    lines: [
      effectImport,
      retryErrorsImport,
      blank,
      ...tracedGet,
      line("call-space", ""),
      line("single-call", 'const request = get("/api/products").pipe('),
      line("single-retry", "  Effect.retry({ times: 1, while: retryable }),"),
      line("effect-telemetry-span", '  Effect.withSpan("products.get")'),
      line("single-end", ")"),
    ],
    focus: ["single-retry"],
  },
];

const snapshotByTitle = new Map(
  Object.entries({
    "Define the shared failures": "03-classify-failures",
    "Regular TypeScript fetch": "01-bare-fetch",
    "Check the response": "02-check-response",
    "Handle a failed connection": "03-classify-failures",
    "Wrap the request in a retry loop": "04-retry-loop",
    "Filter retryable failures": "05-retry-budget",
    "Cap the loop at three retries": "05-retry-budget",
    "Space the retries out": "06-jittered-retry",
    "Name the configurable retry options": "07-with-retry",
    "Choose which errors to retry": "07-with-retry",
    "Choose the delay callback": "07-with-retry",
    "Implement the generic retry operation": "07-with-retry",
    "Choose GET and full jitter at the caller": "07-with-retry",
    "Trace the request": "08-retry-telemetry",
    "Record attempts and scheduled retries": "08-retry-telemetry",
    "Use fetch inside Effect": "09-effect-get",
    "Name the connection error": "09-effect-get",
    "Check the HTTP response": "09-effect-get",
    "Read the inferred type": "09-effect-get",
    "Start the backoff at 250ms": "10-effect-retry",
    "Randomize each delay": "10-effect-retry",
    "Stop after three retries": "10-effect-retry",
    "Compose them at the call site": "10-effect-retry",
    "Opt into tracing": "11-effect-retry-telemetry",
    "Trace the whole retried operation": "11-effect-retry-telemetry",
    "Observe scheduled retries separately": "11-effect-retry-telemetry",
    "Change one caller, not the request": "12-single-retry",
  }),
);

export const day01Frames: ReadonlyArray<SourceFrame> = day01Steps.map((frame) => {
  const snapshot = snapshotByTitle.get(frame.title);
  return snapshot ? { ...frame, snapshot: `day-01/${snapshot}` } : frame;
});
