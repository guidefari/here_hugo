import type { SourceFrame, SourceLine } from "./compile";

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
const policy = [
  line("policy", 'const retryPolicy = Schedule.exponential("250 millis").pipe('),
  line("jitter", "  Schedule.modifyDelay(({ duration }) =>"),
  line("random", "    Effect.map(Random.next, (n) => Duration.times(duration, n))"),
  line("jitter-end", "  ),"),
  line("limit", "  Schedule.upTo({ times: 3 })"),
  line("policy-end", ")"),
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
const blank = line("blank", "");
const effectContract = "Effect<Response, NetworkError | HttpError>";
const sharedContext =
  "NetworkError, HttpError, and retryable are the same small definitions in both versions; they live in the examples repo.";

export const day01Frames: ReadonlyArray<SourceFrame> = [
  {
    title: "Start with a GET",
    filename: "plain/fetch-with-retry.ts",
    explanation:
      "A successful fetch gives us a Response. But a 503 also resolves successfully: fetch only rejects when it cannot complete the request.",
    implication:
      "Awaiting fetch is not enough to distinguish a healthy response from an HTTP failure.",
    contract: "Promise<Response>",
    lines: [plainStart, bareFetch, plainEnd],
    focus: ["bare-fetch"],
  },
  {
    title: "Give the failures names",
    filename: "plain/fetch-with-retry.ts",
    explanation: `Wrap rejected fetches as NetworkError, and non-OK responses as HttpError. ${sharedContext}`,
    implication:
      "We can classify both failures at runtime, but Promise<T> has no slot for the rejection type. A caller only learns which errors can escape if someone keeps a separate contract in sync by hand.",
    contract: "Promise<Response> · no rejection type parameter",
    lines: [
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
    contract: "Promise<Response> · retry limit lives inside the helper",
    lines: [...loopStart, ...loopEnd],
    focus: ["loop", "stop"],
  },
  {
    title: "Space the retries out",
    filename: "plain/fetch-with-retry.ts",
    explanation:
      "Full jitter draws a delay below 250ms, then 500ms, then 1s. After waiting, the loop tries the same idempotent GET again.",
    implication:
      "This works. Changing the policy means changing this helper or designing a configurable retry API of our own.",
    contract: "Promise<Response> · request + retry decision + timing",
    lines: [...loopStart, ...delay, ...loopEnd],
    focus: ["delay", "sleep", "stop"],
  },
  {
    title: "Describe one attempt with Effect",
    filename: "effect/fetch.ts",
    explanation: `Same fetch, same failure categories. tryPromise translates rejection into the typed error channel; Effect.fail handles HTTP failures. ${sharedContext}`,
    implication:
      "The inferred type now names NetworkError and HttpError, and it follows get as get changes. Nobody maintains it by hand. There is still no retry loop in here.",
    contract: effectContract,
    lines: [effectImport, blank, ...effectGet],
    focus: ["effect-promise", "effect-network", "effect-http"],
  },
  {
    title: "Keep the policy separate",
    filename: "effect/retry-policy.ts",
    explanation:
      "Describe exponential delays, multiply each by a random draw, and cap the schedule at three retries. This policy does not make a request.",
    implication:
      "We can reuse or replace the timing policy without editing get. These are separate modules in the examples repo.",
    contract: effectContract,
    lines: [effectImport, blank, ...effectGet, line("policy-space", ""), ...policy],
    focus: ["policy", "random", "limit"],
  },
  {
    title: "Compose them at the call site",
    filename: "demo/main.ts",
    explanation:
      "Effect.retry combines the request with our schedule and retryable predicate. JSON parsing stays outside this retried operation.",
    implication:
      "The behavior matches the plain version. The difference is that retry policy is composed with the request instead of built into it.",
    contract: effectContract,
    lines: [
      effectImport,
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
    contract: effectContract,
    lines: [
      effectImport,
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
