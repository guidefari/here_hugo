import type { SourceFrame, SourceLine } from "./compile";
import { SHARED_SOURCE } from "./hover-types";

const line = (id: string, text: string): SourceLine => ({ id, text });

const plainStart = line(
  "plain-start",
  "async function getWithRetry(url: string): Promise<Response> {",
);
const plainEnd = line("plain-end", "}");
const bareFetch = line("bare-fetch", "  return await fetch(url)");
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
  line("stop", "      if (!retryable(error) || attempt === 3) throw error"),
];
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
  line("random", "    Effect.map(Random.next, (n) => Duration.times(duration, n))"),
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
const retryErrorsImport = line(
  "retry-errors-import",
  'import { NetworkError, HttpError, retryable } from "../shared/errors"',
);
const blank = line("blank", "");
const sharedContext =
  "NetworkError, HttpError, and retryable are the shared definitions we started with.";
const api = (module: string, symbol: string) => ({
  label: `${module}.${symbol}`,
  href: `https://effect.website/docs/v4/api/effect/${module}/#${symbol}`,
});

export const day01HoverSymbols = [
  "getWithRetry",
  "response",
  "retryable",
  "delay",
  "get",
  "tryPromise",
  "fail",
  "retryPolicy",
  "retry",
  "request",
  "NetworkError",
  "HttpError",
  "exponential",
  "modifyDelay",
  "next",
  "times",
  "upTo",
];

export const day01Frames: ReadonlyArray<SourceFrame> = [
  {
    title: "Define the shared failures",
    filename: "shared/errors.ts",
    explanation:
      "Both versions use these exact definitions. NetworkError wraps a rejected fetch. HttpError carries the status of a non-OK response.",
    implication:
      "retryable returns true for network failures and HTTP 502, 503, or 504 only. Both implementations use this predicate to decide whether a failure can be retried.",
    lines: SHARED_SOURCE.trimEnd()
      .split("\n")
      .map((text, index) => line(`shared-${index}`, text)),
    focus: ["shared-0", "shared-2", "shared-8", "shared-9", "shared-10"],
  },
  {
    title: "Start with a GET",
    filename: "plain/fetch-with-retry.ts",
    explanation:
      "A successful fetch gives us a Response. But a 503 also resolves successfully: fetch only rejects when it cannot complete the request.",
    implication:
      "Awaiting fetch is not enough to distinguish a healthy response from an HTTP failure.",
    lines: [plainStart, bareFetch, plainEnd],
    focus: ["bare-fetch"],
  },
  {
    title: "Give the failures names",
    filename: "plain/fetch-with-retry.ts",
    explanation: `Wrap rejected fetches as NetworkError, and non-OK responses as HttpError. ${sharedContext}`,
    implication:
      "We can classify both failures at runtime, but Promise<T> has no slot for the rejection type. A caller only learns which errors can escape if someone keeps a separate contract in sync by hand.",
    lines: [
      errorsImport,
      blank,
      plainStart,
      line("classified-fetch", "  const response = await fetch(url).catch((cause: unknown) => {"),
      line("classified-network", '    throw new NetworkError("Fetch failed", { cause })'),
      line("classified-close", "  })"),
      line("classified-http", "  if (!response.ok) throw new HttpError(response.status)"),
      line("classified-return", "  return response"),
      plainEnd,
    ],
    focus: ["classified-network", "classified-http"],
  },
  {
    title: "Decide what gets another attempt",
    filename: "plain/fetch-with-retry.ts",
    explanation:
      "Put the request inside a loop. Retry only network failures and HTTP 502, 503, or 504; stop after the initial attempt plus three retries. This intermediate version has no delay yet.",
    implication:
      "The helper now owns the request and the retry limit. Permanent failures still leave immediately.",
    lines: [retryErrorsImport, blank, ...loopStart, ...loopEnd],
    focus: ["loop", "stop"],
  },
  {
    title: "Space the retries out",
    filename: "plain/fetch-with-retry.ts",
    explanation:
      "Full jitter draws a delay below 250ms, then 500ms, then 1s. After waiting, the loop tries the same idempotent GET again.",
    implication:
      "This works. Changing the policy means changing this helper or designing a configurable retry API of our own.",
    lines: [retryErrorsImport, blank, ...loopStart, ...delay, ...loopEnd],
    focus: ["delay", "sleep", "stop"],
  },
  {
    title: "Describe one attempt with Effect",
    filename: "effect/fetch.ts",
    explanation: `Same fetch, same failure categories. tryPromise translates rejection into the typed error channel; Effect.fail handles HTTP failures. ${sharedContext}`,
    implication:
      "Hover get: the compiler infers Effect<Response, NetworkError>. HttpError only adds status to a plain Error, so TypeScript folds it into NetworkError; tagged errors keep them apart. Nobody maintains this type by hand.",
    docs: [api("Effect", "fnUntraced"), api("Effect", "tryPromise"), api("Effect", "fail")],
    lines: [effectImport, errorsImport, blank, ...effectGet],
    focus: ["effect-promise", "effect-network", "effect-http"],
  },
  {
    title: "Start the backoff at 250ms",
    filename: "effect/retry-policy.ts",
    explanation:
      'Schedule.exponential("250 millis") describes a delay before each retry: 250ms, 500ms, 1s, then 2s. The default factor is 2, so each delay doubles.',
    implication:
      "The initial request does not wait. This schedule only describes timing; it does not fetch anything or limit the number of retries yet.",
    docs: [api("Schedule", "exponential")],
    lines: [
      effectImport,
      blank,
      line("base-policy", 'const retryPolicy = Schedule.exponential("250 millis")'),
    ],
    focus: ["base-policy"],
  },
  {
    title: "Randomize each delay",
    filename: "effect/retry-policy.ts",
    explanation:
      "Schedule.modifyDelay receives the current delay as duration and replaces it with the duration produced by its callback. Random.next draws a fresh number from 0 inclusive to 1 exclusive; Effect.map uses that number to scale the delay with Duration.times.",
    implication:
      "A draw of 0.4 turns 250ms into 100ms. The retry windows are now below 250ms, 500ms, and 1s. This full jitter spreads clients out instead of having them retry together.",
    docs: [
      api("Schedule", "modifyDelay"),
      api("Random", "next"),
      api("Effect", "map"),
      api("Duration", "times"),
    ],
    lines: [effectImport, blank, ...policy.slice(0, 3), line("jitter-close", "  )"), policyEnd],
    focus: ["jitter", "random"],
  },
  {
    title: "Stop after three retries",
    filename: "effect/retry-policy.ts",
    explanation:
      "Schedule.upTo({ times: 3 }) caps this schedule at three retries. Counting the initial request, that is at most four attempts. pipe passes the schedule through modifyDelay, then upTo.",
    implication:
      "The timing and retry budget are separate from get. We can reuse or replace this policy without editing the request.",
    docs: [api("Schedule", "upTo")],
    lines: [effectImport, errorsImport, blank, ...effectGet, line("policy-space", ""), ...policy],
    focus: ["policy", "random", "limit"],
  },
  {
    title: "Compose them at the call site",
    filename: "demo/main.ts",
    explanation:
      "Effect.retry combines the request with our schedule and retryable predicate. JSON parsing stays outside this retried operation.",
    implication: "get still makes a single attempt. The caller decides how it gets retried.",
    docs: [api("Effect", "retry")],
    lines: [
      effectImport,
      retryErrorsImport,
      blank,
      ...effectGet,
      line("policy-space", ""),
      ...policy,
      line("call-space", ""),
      ...call,
    ],
    focus: ["call", "retry"],
  },
  {
    title: "Change one caller, not the request",
    filename: "demo/main.ts",
    explanation:
      "This caller wants one immediate retry. Replace the retry options here; get and other callers keep their behavior.",
    implication:
      "Plain TypeScript could expose a policy API too. Effect already supplies one, and the request still advertises its failures.",
    docs: [api("Effect", "retry")],
    lines: [
      effectImport,
      retryErrorsImport,
      blank,
      ...effectGet,
      line("call-space", ""),
      line("single-call", 'const request = get("/api/products").pipe('),
      line("single-retry", "  Effect.retry({ times: 1, while: retryable })"),
      line("single-end", ")"),
    ],
    focus: ["single-retry"],
  },
];
