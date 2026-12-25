import type { SourceFrame, SourceLine } from "./compile";
import { compositionFrames, compositionSharedFiles } from "./day-02-composition";
import { inSection } from "./navigation";

const line = (id: string, text: string): SourceLine => ({ id, text });

export const SLEEP_SOURCE = `/**
 * Waits the given number of milliseconds unless the signal aborts first.
 * Aborting clears the timer and rejects with the signal's reason.
 */
export function sleep(ms: number, { signal }: { signal?: AbortSignal } = {}) {
  return new Promise<void>((resolve, reject) => {
    signal?.throwIfAborted()
    const abort = () => {
      clearTimeout(timer)
      signal?.removeEventListener("abort", abort)
      reject(signal?.reason)
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort)
      resolve()
    }, ms)
    signal?.addEventListener("abort", abort, { once: true })
  })
}
`;

export const day02HoverSymbols = [
  "getWithRetry",
  "fetch",
  "sleep",
  "signal",
  "throwIfAborted",
  "retryable",
  "tryPromise",
  "runPromise",
  "spaced",
  "upTo",
  "retry",
  "request",
  "addEventListener",
  "removeEventListener",
  "AbortSignal",
  "NetworkError",
  "HttpError",
  "setTimeout",
  "forEach",
  "repeat",
  "readExport",
  "validateTracks",
  "saveTracks",
];

const errorsImport = line(
  "errors-import",
  'import { NetworkError, HttpError, retryable } from "../shared/errors"',
);
const sleepImport = line("sleep-import", 'import { sleep } from "../shared/sleep"');
const blank = line("blank", "");

const plainStart = line(
  "plain-start",
  "async function getWithRetry(url: string): Promise<Response> {",
);
const signalStart = line(
  "signal-start",
  "async function getWithRetry(url: string, signal?: AbortSignal): Promise<Response> {",
);
const loop = [line("loop", "  for (let attempt = 0; ; attempt++) {"), line("try", "    try {")];
const plainFetch = line(
  "plain-fetch",
  "      const response = await fetch(url).catch((cause: unknown) => {",
);
const signalFetch = line(
  "signal-fetch",
  "      const response = await fetch(url, { signal }).catch((cause: unknown) => {",
);
const fetchRest = [
  line("network-error", '        throw new NetworkError("Fetch failed", { cause })'),
  line("fetch-end", "      })"),
  line("http-error", "      if (!response.ok) throw new HttpError(response.status)"),
];
const returnLine = line("return", "      return response");
const catchLine = line("catch", "    } catch (error) {");
const abortCheck = line("abort-check", "      signal?.throwIfAborted()");
const filters = [
  line("filter", "      if (!retryable(error)) throw error"),
  line("stop", "      if (attempt === 3) throw error"),
];
const jitter = [
  line("delay", "      const delay = Math.random() * 250 * 2 ** attempt"),
  line("timeout", "      await new Promise((resolve) => setTimeout(resolve, delay))"),
];
const plainSleep = line("plain-sleep", "      await sleep(3000)");
const signalSleep = line("signal-sleep", "      await sleep(3000, { signal })");
const loopEnd = [line("catch-end", "    }"), line("loop-end", "  }"), line("end", "}")];

const plainLoop = (wait: ReadonlyArray<SourceLine>) => [
  plainStart,
  ...loop,
  plainFetch,
  ...fetchRest,
  returnLine,
  catchLine,
  ...filters,
  ...wait,
  ...loopEnd,
];
const signalLoop = (wait: SourceLine) => [
  signalStart,
  ...loop,
  signalFetch,
  ...fetchRest,
  returnLine,
  catchLine,
  abortCheck,
  ...filters,
  wait,
  ...loopEnd,
];

const originalLines = [errorsImport, sleepImport, blank, ...plainLoop([plainSleep])];
const fetchOnlyLines = [errorsImport, sleepImport, blank, ...signalLoop(plainSleep)];
const typescriptLines = [errorsImport, sleepImport, blank, ...signalLoop(signalSleep)];

const sleepLines = SLEEP_SOURCE.trimEnd()
  .split("\n")
  .map((text, index) => line(`sleep-${index}`, text));

const effectImport = line("effect-import", 'import { Effect, Schedule } from "effect"');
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
const effectPolicy = line(
  "effect-policy",
  'const retryPolicy = Schedule.spaced("3 seconds").pipe(Schedule.upTo({ times: 3 }))',
);
const effectRun = [
  line("effect-run-start", "const getWithRetry = (url: string, signal?: AbortSignal) => {"),
  line(
    "effect-request",
    "  const request = get(url).pipe(Effect.retry({ schedule: retryPolicy, while: retryable }))",
  ),
  line("effect-run", "  return Effect.runPromise(request, { signal })"),
  line("effect-run-end", "}"),
];
const effectBase = [effectImport, errorsImport, blank, ...effectGet];
export const day02SharedFiles: ReadonlyMap<string, string> = new Map([
  ["sleep.ts", SLEEP_SOURCE],
  ["products.ts", [...effectBase.map(({ text }) => text), "export { get }"].join("\n")],
  ...compositionSharedFiles,
]);
const effectLines = [
  ...effectBase,
  line("effect-policy-space", ""),
  effectPolicy,
  line("effect-run-space", ""),
  ...effectRun,
];

const text = (frame: Omit<SourceFrame, "filename" | "lines" | "focus">): SourceFrame => ({
  ...frame,
  filename: "",
  lines: [],
  focus: [],
});

const plainBlocks = (wait: string, cancelled: ReadonlyArray<string>) => ({
  request: ["plain-fetch"],
  response: ["plain-fetch", "return"],
  rejected: ["plain-fetch", "http-error"],
  failed: ["plain-fetch", "network-error", "fetch-end"],
  wait: [wait],
  cancelled,
  completed: ["return"],
});
const signalBlocks = (wait: string, cancelled: ReadonlyArray<string>) => ({
  request: ["signal-fetch"],
  response: ["signal-fetch", "return"],
  rejected: ["signal-fetch", "http-error"],
  failed: ["signal-fetch", "network-error", "fetch-end", "catch", "abort-check"],
  wait: [wait],
  cancelled,
  completed: ["return"],
});
const effectBlocks = {
  request: ["effect-fetch", "effect-promise", "effect-promise-end"],
  response: ["effect-promise", "effect-fetch", "effect-promise-end", "effect-return"],
  rejected: ["effect-promise", "effect-fetch", "effect-promise-end", "effect-http"],
  failed: ["effect-promise", "effect-fetch", "effect-run"],
  wait: ["effect-policy"],
  cancelled: ["effect-run"],
  completed: ["effect-return"],
};

const loopProse = {
  id: "day1-loop",
  text: "I've stripped back Day 1's example to focus on cancellation.",
};
const sleepProse = {
  id: "fixed-sleep",
  text: "For this demo, the jittered retry wait becomes a fixed 3s `sleep(3000)`, long enough to watch.",
};
const signalProse = {
  id: "fetch-signal",
  text: "`AbortController` sends the cancellation; `AbortSignal` carries it. Pass the `signal` to `fetch`, then call `controller.abort()` to stop the request.",
};
const checkProse = {
  id: "abort-check",
  text: "Our `catch` turns every `fetch` failure into a `NetworkError`, including cancellation. Before retrying, check whether the request was cancelled.",
};
const abortExitProse = {
  id: "abort-exit",
  text: "If it was, `throwIfAborted` throws the cancellation reason and stops the loop. Otherwise, retry handling continues.",
};
const listenProse = {
  id: "sleep-listens",
  text: "`setTimeout` knows nothing about `AbortSignal`, so `sleep` connects the two. If the `signal` is already aborted, it rejects straight away. If it aborts later, `sleep` clears the `timer` and rejects with the reason from the `signal`.",
};
const uglyProse = {
  id: "sleep-ugly",
  text: "It works. But idk about you, this is a very ugly function. Reading it makes me feel like this:",
};
const sleepSignalProse = {
  id: "sleep-signal",
  text: "Now pass the same `signal` to `sleep`. Both the request and `sleep(3000)` can stop when the user leaves.",
};
const effectGetProse = {
  id: "effect-get-signal",
  text: "The Effect version in Day 1 already passed the `signal` from `Effect.tryPromise` to `fetch`. That connection lets interruption abort the request.",
};
const effectRunProse = {
  id: "effect-run-signal",
  text: "Pass the cancellation `signal` to `Effect.runPromise`. Aborting it interrupts the whole program, including the request in flight and the schedule's wait. There is no `sleep` to remember.",
};

export const day02Frames: ReadonlyArray<SourceFrame> = [
  text({
    section: "The problem",
    title: "Abort controllers and signals",
    explanation:
      "In Day 1, we added retries to a `fetch` request. Now I want to cancel the request when I navigate away from the page.",
    implication: "I'll start with the TypeScript version, then do the same with Effect.",
    docs: [
      {
        label: "Day 2 code and runnable examples",
        href: "https://github.com/guidefari/effect-pilled/tree/main/packages/day-02-cancellation",
        icon: "/walkthrough/github.svg",
        description: "GitHub · TypeScript and Effect side by side",
      },
    ],
  }),
  {
    section: "Plain TypeScript",
    title: "Start from a stripped-back Day 1",
    snapshot: "day-02/01-jittered-retry",
    filename: "plain/get-with-retry.ts",
    group: "plain",
    prose: [loopProse],
    explanation: loopProse.text,
    implication: "",
    lines: [errorsImport, blank, ...plainLoop(jitter)],
    focus: ["delay", "timeout"],
  },
  {
    section: "Plain TypeScript",
    title: "Swap the jittered wait for a fixed 3s sleep",
    snapshot: "day-02/02-ignores-abort",
    filename: "plain/get-with-retry.ts",
    group: "plain",
    prose: [loopProse, sleepProse],
    explanation: sleepProse.text,
    implication: "",
    lines: originalLines,
    focus: ["sleep-import", "plain-sleep"],
    references: [{ text: "sleep", line: "plain-sleep", symbol: "sleep" }],
  },
  {
    section: "Plain TypeScript",
    title: "Scenario: user leaves during the 3s sleep",
    snapshot: "day-02/02-ignores-abort",
    filename: "plain/get-with-retry.ts",
    explanation:
      "Request 1 gets a `503`, so the loop calls `sleep(3000)`. The user leaves 1.2s into the sleep.",
    implication:
      "The 3s sleep finishes and request 2 goes out anyway. Fetching data for absolutely nobody. Memory leak type beat. Strictly, this is wasted work.",
    lines: originalLines,
    focus: ["plain-sleep"],
    references: [
      {
        text: "503",
        line: "http-error",
        symbol: "HttpError",
        note: "503 is not ok, so this line throws HttpError.",
      },
    ],
    links: [
      {
        text: "wasted work",
        href: "https://research.guidefari.com/reports/js-resource-pileup/",
      },
    ],
    run: {
      example: "original",
      leave: "wait",
      blocks: plainBlocks("plain-sleep", ["catch"]),
      expect: { outcome: "completed", attempts: 2, stops: "never" },
    },
  },
  {
    section: "Plain TypeScript",
    title: "Pass a signal to fetch",
    snapshot: "day-02/03-signal-on-fetch",
    filename: "plain/get-with-retry.ts",
    group: "fetch-signal",
    prose: [signalProse],
    explanation: signalProse.text,
    implication: "",
    lines: fetchOnlyLines.filter(({ id }) => id !== "abort-check"),
    focus: ["signal-start", "signal-fetch"],
    references: [
      { text: "AbortSignal", line: "signal-start", symbol: "AbortSignal" },
      { text: "signal", line: "signal-fetch", symbol: "signal" },
      { text: "fetch", line: "signal-fetch", symbol: "fetch" },
    ],
    docs: [
      {
        label: "AbortSignal",
        href: "https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal",
        icon: "/walkthrough/mdn.png",
        description: "MDN · how cancellation signals work",
      },
      {
        label: "AbortController",
        href: "https://developer.mozilla.org/en-US/docs/Web/API/AbortController",
        icon: "/walkthrough/mdn.png",
        description: "MDN · creating a signal and cancelling work",
      },
    ],
  },
  {
    section: "Plain TypeScript",
    title: "Don't retry an abort",
    snapshot: "day-02/03-signal-on-fetch",
    filename: "plain/get-with-retry.ts",
    group: "fetch-signal",
    prose: [signalProse, checkProse, abortExitProse],
    explanation: checkProse.text,
    implication: "",
    lines: fetchOnlyLines,
    focus: ["abort-check"],
    references: [
      { text: "AbortSignal", line: "signal-start", symbol: "AbortSignal" },
      { text: "signal", line: "signal-fetch", symbol: "signal" },
      { text: "fetch", line: "signal-fetch", symbol: "fetch" },
      { text: "NetworkError", line: "network-error", symbol: "NetworkError" },
      { text: "throwIfAborted", line: "abort-check", symbol: "throwIfAborted" },
    ],
  },
  {
    section: "Plain TypeScript",
    title: "Scenario: user leaves during a request",
    snapshot: "day-02/03-signal-on-fetch",
    filename: "plain/get-with-retry.ts",
    explanation: "The user leaves 1.2s into request 1.",
    implication:
      "`fetch` rejects, `signal?.throwIfAborted()` rethrows the abort, and the loop stops at once. Looks fixed...right?",
    lines: fetchOnlyLines,
    focus: ["signal-fetch"],
    references: [
      { text: "fetch", line: "signal-fetch", symbol: "fetch" },
      { text: "throwIfAborted", line: "abort-check", symbol: "throwIfAborted" },
    ],
    run: {
      example: "fetch-only",
      leave: "request",
      blocks: signalBlocks("plain-sleep", ["abort-check"]),
      expect: { outcome: "cancelled", attempts: 1, stops: "at once" },
    },
  },
  {
    section: "Plain TypeScript",
    title: "Scenario: user leaves during the sleep, signal on fetch only",
    snapshot: "day-02/03-signal-on-fetch",
    filename: "plain/get-with-retry.ts",
    explanation: "Same code. This time the user leaves 1.2s into the 3s sleep.",
    implication:
      "No second request goes out, but the operation settles only when the sleep finishes, nearly 2s after the user left. `sleep` never heard about the signal.",
    lines: fetchOnlyLines,
    focus: ["plain-sleep"],
    references: [{ text: "sleep", line: "plain-sleep", symbol: "sleep" }],
    run: {
      example: "fetch-only",
      leave: "wait",
      blocks: signalBlocks("plain-sleep", ["abort-check"]),
      expect: { outcome: "cancelled", attempts: 1, stops: "after the wait" },
    },
  },
  {
    section: "Plain TypeScript",
    title: "Make sleep listen to the signal",
    snapshot: "day-02/04-signal-on-sleep",
    filename: "shared/sleep.ts",
    group: "sleep",
    prose: [listenProse],
    explanation: listenProse.text,
    implication: "",
    lines: sleepLines,
    focus: sleepLines.slice(6, 15).map(({ id }) => id),
    references: [
      { text: "setTimeout", line: "sleep-12", symbol: "setTimeout" },
      { text: "AbortSignal", line: "sleep-4", symbol: "AbortSignal" },
      { text: "sleep", line: "sleep-4", symbol: "sleep" },
      { text: "signal", line: "sleep-4", symbol: "signal" },
      { text: "timer", line: "sleep-12", symbol: "timer" },
    ],
  },
  {
    section: "Plain TypeScript",
    title: "Count the cost of this plumbing",
    snapshot: "day-02/04-signal-on-sleep",
    filename: "shared/sleep.ts",
    group: "sleep",
    prose: [listenProse, uglyProse],
    explanation: uglyProse.text,
    implication:
      "Each project and team ends up with its own slightly different way of writing this kind of plumbing. It takes a lot of discipline to set up, and even more to maintain.",
    lines: sleepLines,
    focus: sleepLines.slice(4).map(({ id }) => id),
    references: [
      { text: "setTimeout", line: "sleep-12", symbol: "setTimeout" },
      { text: "AbortSignal", line: "sleep-4", symbol: "AbortSignal" },
      { text: "sleep", line: "sleep-4", symbol: "sleep" },
      { text: "signal", line: "sleep-4", symbol: "signal" },
      { text: "timer", line: "sleep-12", symbol: "timer" },
    ],
    figure: {
      src: "https://media.guidefari.com/effect-pilled/day-02/shape-sorter-meme.png",
      alt: "Crying cartoon character forcing a square block into the round hole of a shape-sorter toy",
      width: 698,
      height: 500,
      caption: "Meme template via imgflip",
    },
  },
  {
    section: "Plain TypeScript",
    title: "Pass the signal to sleep too",
    snapshot: "day-02/04-signal-on-sleep",
    filename: "plain/get-with-retry.ts",
    prose: [sleepSignalProse],
    explanation: sleepSignalProse.text,
    implication: "",
    lines: typescriptLines,
    focus: ["signal-sleep"],
    references: [
      { text: "signal", line: "signal-sleep", symbol: "signal" },
      { text: "sleep", line: "signal-sleep", symbol: "sleep" },
    ],
  },
  {
    section: "Plain TypeScript",
    title: "Scenario: user leaves during the sleep, signal on sleep too",
    snapshot: "day-02/04-signal-on-sleep",
    filename: "plain/get-with-retry.ts",
    explanation: "The user leaves 1.2s into the 3s sleep, as before.",
    implication:
      "`sleep` clears its `timer` and rejects, and the operation settles straight away. One request and no wasted waiting.",
    lines: typescriptLines,
    focus: ["signal-sleep"],
    references: [{ text: "sleep", line: "signal-sleep", symbol: "sleep" }],
    run: {
      example: "typescript",
      leave: "wait",
      blocks: signalBlocks("signal-sleep", ["signal-sleep"]),
      expect: { outcome: "cancelled", attempts: 1, stops: "at once" },
    },
  },
  text({
    section: "Effect",
    title: "Now, the Effect way: interruption",
    explanation:
      "The TypeScript fix was a parameter, two arguments and a check. Each new `await` added to that loop needs the same care.",
    implication:
      "Effect passes interruption through the whole program instead, so the request and the wait stop together. The Effect runtime makes that possible. We'll dig into how it works at a later stage.",
    docs: [
      {
        label: "Effect runtime",
        href: "https://effect.website/docs/v4/runtime/",
        icon: "/walkthrough/effect.svg",
        description: "Effect docs · what runs your program",
      },
    ],
  }),
  {
    section: "Effect",
    title: "Reuse Day 1's fetch signal",
    snapshot: "day-02/05-effect-interruption",
    filename: "effect/get-with-retry.ts",
    group: "effect",
    prose: [effectGetProse],
    explanation: effectGetProse.text,
    implication: "",
    lines: effectBase,
    focus: ["effect-fetch"],
    references: [
      { text: "Effect.tryPromise", line: "effect-promise", symbol: "tryPromise" },
      { text: "signal", line: "effect-fetch", symbol: "signal" },
      { text: "fetch", line: "effect-fetch", symbol: "fetch" },
    ],
  },
  {
    section: "Effect",
    title: "Pass the signal to runPromise",
    snapshot: "day-02/05-effect-interruption",
    filename: "effect/get-with-retry.ts",
    group: "effect",
    prose: [effectGetProse, effectRunProse],
    explanation: effectRunProse.text,
    implication: "",
    lines: effectLines,
    focus: ["effect-run"],
    references: [
      { text: "Effect.tryPromise", line: "effect-promise", symbol: "tryPromise" },
      { text: "Effect.runPromise", line: "effect-run", symbol: "runPromise" },
      { text: "signal", line: "effect-fetch", symbol: "signal" },
      { text: "fetch", line: "effect-fetch", symbol: "fetch" },
    ],
  },
  {
    section: "Effect",
    title: "Scenario: user leaves during a request, in Effect",
    snapshot: "day-02/05-effect-interruption",
    filename: "effect/get-with-retry.ts",
    explanation: "The user leaves 1.2s into request 1.",
    implication:
      "`runPromise` interrupts the program, `tryPromise` aborts its `signal`, and `fetch` rejects. Nothing is retried.",
    lines: effectLines,
    focus: ["effect-fetch"],
    references: [
      { text: "runPromise", line: "effect-run", symbol: "runPromise" },
      { text: "tryPromise", line: "effect-promise", symbol: "tryPromise" },
      { text: "fetch", line: "effect-fetch", symbol: "fetch" },
    ],
    run: {
      example: "effect",
      leave: "request",
      blocks: effectBlocks,
      expect: { outcome: "cancelled", attempts: 1, stops: "at once" },
    },
  },
  {
    section: "Effect",
    title: "Scenario: user leaves during the retry wait, in Effect",
    snapshot: "day-02/05-effect-interruption",
    filename: "effect/get-with-retry.ts",
    explanation: "The user leaves 1.2s into the schedule's 3s wait.",
    implication:
      "Interrupting the retry cancels the scheduled wait too. That's the same result as the corrected TypeScript, without passing `signal` to every `await`.",
    lines: effectLines,
    focus: ["effect-policy"],
    run: {
      example: "effect",
      leave: "wait",
      blocks: effectBlocks,
      expect: { outcome: "cancelled", attempts: 1, stops: "at once" },
    },
  },
  text({
    section: "Other times to cancel",
    title: "Other times to cancel",
    explanation:
      "Leaving a page is one reason to cancel. More generally: when nobody needs the result anymore, stop the work.",
    implication:
      "In Effect, it's the same move every time: pass a `signal` to `runPromise` and abort it.",
    points: [
      "A user cancels a long import",
      "A user leaves while a batch of requests is loading",
      "A user closes a dashboard that refreshes itself",
    ],
  }),
  ...inSection("Other times to cancel", compositionFrames),
  text({
    section: "Wrap up",
    title: "TL;DR",
    explanation:
      "Pass the `signal` at the boundary. Effect carries interruption through its operations. Connect the `signal` when wrapping a `Promise` API, as we did with `fetch`.",
    implication: "",
    docs: [
      {
        label: "Run the Day 2 examples",
        href: "https://github.com/guidefari/effect-pilled/tree/main/packages/day-02-cancellation",
        icon: "/walkthrough/github.svg",
        description: "TypeScript, Effect, and the composition examples",
      },
      {
        label: "AbortSignal",
        href: "https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal",
        icon: "/walkthrough/mdn.png",
        description: "MDN · the browser's cancellation signal",
      },
      {
        label: "Effect.tryPromise",
        href: "https://effect.website/docs/v4/api/effect/Effect/#tryPromise",
        icon: "/walkthrough/effect.svg",
        description: "Effect API · the signal passed to try",
      },
      {
        label: "Effect.runPromise",
        href: "https://effect.website/docs/v4/api/effect/Effect/#runPromise",
        icon: "/walkthrough/effect.svg",
        description: "Effect API · running with a cancellation signal",
      },
    ],
  }),
];
