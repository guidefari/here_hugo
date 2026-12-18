import typescriptSource from "./snapshots/day-04/01-typescript/src/consume.ts?raw";
import effectSource from "./snapshots/day-04/02-effect/src/consume.ts?raw";
import protocolSource from "./snapshots/day-04/01-typescript/src/protocol.ts?raw";
import fallbackSource from "./snapshots/day-04/10-fallback/src/typescript.ts?raw";
import fallbackEffectSource from "./snapshots/day-04/10-fallback/src/effect.ts?raw";
import type { SourceFrame, SourceLine } from "./compile";

const lines = (prefix: string, source: string): ReadonlyArray<SourceLine> =>
  source
    .trimEnd()
    .split("\n")
    .map((text, index) => ({ id: `${prefix}-${index}`, text }));
const plain = lines("http-ts", typescriptSource);
const effect = lines("http-effect", effectSource);
const protocol = lines("http-protocol", protocolSource);
const fallback = lines("fallback-ts", fallbackSource);
const fallbackEffect = lines("fallback-effect", fallbackEffectSource);
const marginalia =
  "https://github.com/planetaryescape/marginalia/blob/88abe8780a7e8e9190a77944f38d9d95627c6cc3/packages/backend/convex/lib";
const find = (source: ReadonlyArray<SourceLine>, ...needles: ReadonlyArray<string>) =>
  source.flatMap((line) => (needles.some((needle) => line.text.includes(needle)) ? [line.id] : []));
const reference = (source: ReadonlyArray<SourceLine>, text: string, at: string, symbol: string) => {
  const line = source.find((line) => line.text.includes(at));
  if (!line) {
    throw new Error(`Missing HTTP reference: ${at}`);
  }
  return { text, line: line.id, symbol };
};
const api = (module: string, symbol: string) => ({
  label: `${module}.${symbol}`,
  href: `https://effect.website/docs/v4/api/effect/${module}/#${symbol}`,
  icon: "/walkthrough/effect.svg",
});
const plainFrame = {
  section: "Stream an answer",
  technology: "typescript",
  snapshot: "day-04/01-typescript",
  group: "http-typescript",
  filename: "src/consume.ts",
  lines: plain,
} satisfies Partial<SourceFrame>;
const effectFrame = {
  section: "Stream an answer",
  technology: "effect",
  snapshot: "day-04/02-effect",
  group: "http-effect",
  filename: "src/consume.ts",
  lines: effect,
} satisfies Partial<SourceFrame>;

export const httpHoverSymbols = [
  "events",
  "TextDecoderStream",
  "EventSourceParserStream",
  "decode",
  "consume",
  "read",
  "cancel",
  "releaseLock",
  "throwIfAborted",
  "any",
  "fromReadableStream",
  "mapEffect",
  "takeUntil",
  "runForEach",
  "acquireUseRelease",
  "tryPromise",
  "runPromiseExit",
  "completed",
  "answer",
  "emit",
  "started",
  "backup",
  "fromAsyncIterable",
  "onFirst",
  "catchIf",
  "orElseIfEmpty",
];

export const httpFrames: ReadonlyArray<SourceFrame> = [
  {
    section: "Stream an answer",
    title: "Streaming HTTP responses",
    filename: "",
    explanation:
      "You ask a chatbot, “What time does the café close on weekdays?” The reply appears a few words at a time. How does the app display those words while the model is still generating the answer?",
    implication:
      "The server sends pieces of the answer in a single HTTP response. `response.text()` waits for the entire body. Reading `response.body` as a stream lets the app show each piece as it arrives. Here’s how that works in TypeScript and then with Effect.",
    lines: [],
    focus: [],
  },
  {
    section: "Stream an answer",
    title: "Turn incoming bytes into messages",
    technology: "typescript",
    snapshot: "day-04/01-typescript",
    filename: "src/protocol.ts",
    lines: protocol,
    focus: find(
      protocol,
      "response.body",
      ".pipeThrough",
      "EventSourceParserStream",
      "TextDecoderStream",
    ),
    explanation:
      "In Marginalia, the backend reads server-sent events (SSE) from a model provider. One read might contain two events or end halfway through the “é” in “café”.",
    implication:
      "Bhekani’s reader uses `TextDecoderStream` to turn bytes into text, then buffers incomplete lines. This example uses the same decoder and lets `EventSourceParserStream` separate the events. Each event carries new text (a delta), a completion notice or an error.",
    links: [{ text: "Bhekani’s reader", href: `${marginalia}/sse.ts#L3-L24` }],
    references: [
      reference(protocol, "TextDecoderStream", "new TextDecoderStream", "TextDecoderStream"),
      reference(
        protocol,
        "EventSourceParserStream",
        "new EventSourceParserStream",
        "EventSourceParserStream",
      ),
    ],
    docs: [
      {
        label: "eventsource-parser stream",
        href: "https://github.com/rexxars/eventsource-parser#stream-usage",
      },
      {
        label: "TextDecoderStream",
        href: "https://developer.mozilla.org/en-US/docs/Web/API/TextDecoderStream",
      },
    ],
  },
  {
    ...plainFrame,
    execution: { demo: "typescript", mode: "success", line: find(plain, "emit(answer)")[0] ?? "" },
    title: "Show the answer as it arrives",
    explanation:
      "`reader.read` waits for the next event. Each delta contains only the new text. The loop appends it to `answer` so the chat can replace the message each time `emit` runs.",
    implication:
      "When `completed` arrives, the function returns the answer. The `finally` block cancels the reader and releases its lock even if the server keeps the connection open.",
    focus: find(
      plain,
      "reader.read()",
      "decode(next.value)",
      'event.type === "completed"',
      "answer +=",
      "emit(answer)",
    ),
    references: [
      reference(plain, "reader.read", "await reader.read()", "read"),
      reference(plain, "answer", 'let answer = ""', "answer"),
      reference(plain, "emit", "emit(answer)", "emit"),
    ],
    docs: [
      {
        label: "ReadableStreamDefaultReader.read",
        href: "https://developer.mozilla.org/en-US/docs/Web/API/ReadableStreamDefaultReader/read",
      },
    ],
  },
  {
    ...effectFrame,
    execution: { demo: "effect", mode: "success", line: find(effect, "emit(answer)")[0] ?? "" },
    title: "Let Stream read the next event",
    explanation:
      "The provider can finish an answer and leave the HTTP connection open. Waiting for the connection to close would leave the chat showing a spinner. `Stream.takeUntil` passes the completion event through and stops reading immediately.",
    implication:
      "`Stream.fromReadableStream` adapts the response stream for Effect. `Stream.mapEffect` decodes each message. `Stream.runForEach` updates the reply as text arrives. Effect handles the read loop and releases the reader.",
    focus: find(
      effect,
      "Stream.fromReadableStream",
      "Stream.mapEffect",
      "Stream.takeUntil",
      "Stream.runForEach",
      "answer +=",
      "emit(answer)",
    ),
    references: [
      reference(
        effect,
        "Stream.fromReadableStream",
        "Stream.fromReadableStream",
        "fromReadableStream",
      ),
      reference(effect, "Stream.mapEffect", "Stream.mapEffect", "mapEffect"),
      reference(effect, "Stream.runForEach", "Stream.runForEach", "runForEach"),
      reference(effect, "Stream.takeUntil", "Stream.takeUntil", "takeUntil"),
    ],
    docs: [
      api("Stream", "fromReadableStream"),
      api("Stream", "runForEach"),
      api("Stream", "takeUntil"),
    ],
  },
  {
    ...plainFrame,
    execution: {
      demo: "typescript",
      mode: "stop",
      line: find(plain, "reader.releaseLock")[0] ?? "",
    },
    section: "Press Stop",
    title: "Cancel fetch and the reader when the user presses Stop",
    explanation:
      "You press Stop after “On weekdays,”. `AbortSignal.any` lets either the Stop button or the cleanup code abort the fetch, even while the reader waits for more text.",
    implication:
      "`throwIfAborted` checks the signal before and after each read. The app keeps the words already on screen and marks the answer as stopped.",
    focus: find(
      plain,
      "AbortSignal.any",
      "throwIfAborted",
      "open(requestSignal)",
      "signal.aborted",
      "finally",
      "lifetime.abort",
      "reader.cancel",
      "reader.releaseLock",
    ),
    references: [
      reference(plain, "AbortSignal.any", "AbortSignal.any", "any"),
      reference(plain, "throwIfAborted", "requestSignal.throwIfAborted()", "throwIfAborted"),
    ],
    docs: [
      {
        label: "AbortSignal.any",
        href: "https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal/any_static",
      },
    ],
  },
  {
    ...effectFrame,
    execution: {
      demo: "effect",
      mode: "stop",
      line: find(effect, "Effect.runPromiseExit")[0] ?? "",
    },
    section: "Press Stop",
    title: "Interrupt the stream when the user presses Stop",
    explanation:
      "Pass the Stop button’s signal to `Effect.runPromiseExit`. Pressing Stop interrupts the running program, including the stream reading the response.",
    implication:
      "`Effect.acquireUseRelease` aborts the request when the program exits. The client stops reading. Whether the provider also stops generating or billing depends on its API.",
    focus: find(
      effect,
      "Effect.acquireUseRelease",
      "lifetime.abort",
      "Effect.runPromiseExit",
      "signal.aborted",
      "Stream.fromReadableStream",
    ),
    references: [
      reference(effect, "Effect.runPromiseExit", "Effect.runPromiseExit", "runPromiseExit"),
      reference(
        effect,
        "Effect.acquireUseRelease",
        "Effect.acquireUseRelease",
        "acquireUseRelease",
      ),
    ],
    docs: [api("Effect", "runPromiseExit"), api("Effect", "acquireUseRelease")],
  },
  {
    ...plainFrame,
    execution: { demo: "typescript", mode: "disconnect", line: find(plain, "next.done")[0] ?? "" },
    section: "Lose the connection",
    title: "Keep the unfinished answer",
    explanation:
      "The response ends after “On weekdays, the café closes”. `reader.read` says `done`. That means there are no more bytes. Marginalia’s ChatGPT adapter checks for a separate `response.completed` event. The test server calls it `completed`.",
    links: [
      { text: "Marginalia’s ChatGPT adapter", href: `${marginalia}/chatgptResponses.ts#L218-L268` },
    ],
    implication:
      "The app keeps the partial answer and shows an error. A `failed` event gives the app a reason to display. A broken connection can also cause the read itself to fail.",
    focus: find(
      plain,
      "next.done",
      'event.type === "failed"',
      'event.type === "completed"',
      "catch (cause)",
      'status: "failed"',
      "finally",
    ),
    references: [reference(plain, "reader.read", "await reader.read()", "read")],
  },
  {
    ...effectFrame,
    execution: {
      demo: "effect",
      mode: "disconnect",
      line: find(effect, "if (!completed)")[0] ?? "",
    },
    section: "Lose the connection",
    title: "Check for the completion event",
    explanation:
      "Effect can finish reading the stream without an error even when the answer is incomplete. That’s why the function checks `completed` after the last event.",
    implication:
      "If it’s false, the function returns the partial text with an error. Retrying automatically could start a different answer or repeat the words already on screen.",
    focus: find(
      effect,
      "let completed",
      'event.type === "failed"',
      'event.type === "completed"',
      "if (!completed)",
      "Effect.catch",
      'status: "failed"',
    ),
    references: [reference(effect, "completed", "let completed = false", "completed")],
    docs: [api("Stream", "runForEach"), api("Effect", "acquireUseRelease")],
  },
  {
    title: "Try another provider before the first word",
    section: "Switch providers",
    filename: "src/typescript.ts",
    technology: "typescript",
    snapshot: "day-04/10-fallback",
    lines: fallback,
    execution: {
      demo: "typescript",
      mode: "fallback",
      line: find(fallback, "yield* backup")[0] ?? "",
    },
    explanation:
      "What if the provider fails before the first word appears? Marginalia tries another model. Once the reader has seen even a few words, switching could splice two different answers together.",
    implication:
      "This example uses two providers. Each returns an async iterable of text. If the first provider is unavailable or returns an empty reply, the function tries `backup`. Once `started` is true, the caller keeps the partial answer and reports the failure.",
    links: [
      { text: "Marginalia tries another model", href: `${marginalia}/answerStream.ts#L33-L108` },
    ],
    focus: find(fallback, "started", "yield* backup"),
    references: [
      reference(fallback, "started", "let started", "started"),
      reference(fallback, "backup", "yield* backup", "backup"),
    ],
    docs: [
      {
        label: "Marginalia: handle a failure after text arrives",
        href: `${marginalia}/answerStream.ts#L143-L192`,
        icon: "/walkthrough/github.svg",
      },
    ],
  },
  {
    title: "Switch only if the stream is empty",
    section: "Switch providers",
    filename: "src/effect.ts",
    technology: "effect",
    snapshot: "day-04/10-fallback",
    lines: fallbackEffect,
    execution: {
      demo: "effect",
      mode: "fallback",
      line: find(fallbackEffect, "Stream.orElseIfEmpty")[0] ?? "",
    },
    explanation:
      "`Stream.fromAsyncIterable` accepts the same provider output. `Stream.onFirst` sets `started` when the first piece of text arrives. `Stream.catchIf` turns only an early availability failure into an empty stream.",
    implication:
      "`Stream.orElseIfEmpty` starts the backup on either kind of empty result. The check for `signal.aborted` prevents Stop from starting another request.",
    focus: find(fallbackEffect, "Stream.onFirst", "Stream.catchIf", "Stream.orElseIfEmpty"),
    references: ["fromAsyncIterable", "onFirst", "catchIf", "orElseIfEmpty"].map((symbol) =>
      reference(fallbackEffect, `Stream.${symbol}`, `Stream.${symbol}`, symbol),
    ),
    docs: [
      api("Stream", "fromAsyncIterable"),
      api("Stream", "catchIf"),
      api("Stream", "orElseIfEmpty"),
    ],
  },
];
