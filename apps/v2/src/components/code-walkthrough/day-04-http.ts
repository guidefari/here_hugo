import typescriptSource from "./snapshots/day-04/01-typescript/src/consume.ts?raw";
import effectSource from "./snapshots/day-04/02-effect/src/consume.ts?raw";
import protocolSource from "./snapshots/day-04/01-typescript/src/protocol.ts?raw";
import fallbackEffectSource from "./snapshots/day-04/10-fallback/src/effect.ts?raw";
import reconnectSource from "./snapshots/day-04/11-recovery/src/reconnect.ts?raw";
import retrySource from "./snapshots/day-04/11-recovery/src/retry.ts?raw";
import type { SourceFrame, SourceLine } from "./compile";

const lines = (prefix: string, source: string): ReadonlyArray<SourceLine> =>
  source
    .trimEnd()
    .split("\n")
    .map((text, index) => ({ id: `${prefix}-${index}`, text }));
const plain = lines("http-ts", typescriptSource);
const effect = lines("http-effect", effectSource);
const protocol = lines("http-protocol", protocolSource);
const fallbackEffect = lines("fallback-effect", fallbackEffectSource);
const reconnect = lines("reconnect", reconnectSource);
const retry = lines("retry", retrySource);
const blah =
  "https://github.com/planetaryescape/blah.chat/blob/685ca175544ec4b3ea7968591c2fb52dc84e4dd4";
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
  "forkChild",
  "match",
  "waitForRetry",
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
    title: "Stop reading as soon as the answer is complete",
    explanation:
      "Marginalia’s ChatGPT adapter returns as soon as the provider sends `response.completed`. The connection can stay open longer than the answer takes to generate. Waiting for it to close would leave the chat showing a spinner.",
    links: [
      { text: "Marginalia’s ChatGPT adapter", href: `${marginalia}/chatgptResponses.ts#L218-L228` },
    ],
    implication:
      "Here the test server calls that event `completed`. `Stream.takeUntil` passes it to `Stream.runForEach` so the app can mark the reply complete. Then Effect releases the reader.",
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
      reference(effect, "completed", "let completed = false", "completed"),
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
    ...effectFrame,
    execution: {
      demo: "effect",
      mode: "stop",
      line: find(effect, "Effect.runPromiseExit")[0] ?? "",
    },
    section: "Press Stop",
    title: "Cancel a request while waiting for more text",
    explanation:
      "You ask a chat app when the café closes. Your browser sends the question to the app’s server. The server asks an AI provider for the answer and passes the text back to your browser as it arrives.",
    prose: [
      {
        id: "reply-path",
        text: "Reply: AI provider → App server → Your browser",
      },
      {
        id: "stop-wait",
        text: "You see “On weekdays,” then nothing. The AI provider keeps the connection open but sends no more text. You press Stop.",
      },
      {
        id: "stop-path",
        text: "Stop: Your browser → App server → Cancel the request to the AI provider",
      },
      {
        id: "stop-backend",
        text: "The app server is waiting for more text. If it checks for Stop only when it receives text, it never gets to that check. In Marginalia, the server can interrupt the read as soon as the browser cancels its request.",
      },
    ],
    links: [{ text: "interrupt the read", href: `${marginalia}/answerStream.ts#L131-L158` }],
    implication:
      "Here, `consume` plays the app server’s part. The demo runs in your browser and simulates the provider’s reply and the click. `Effect.runPromiseExit` listens for Stop while the read is in progress. When Stop interrupts the read, `Effect.acquireUseRelease` runs the cleanup function that aborts the request.",
    focus: find(
      effect,
      "Effect.acquireUseRelease",
      "lifetime.abort",
      "Effect.runPromiseExit",
      "signal.aborted",
      "Stream.fromReadableStream",
    ),
    references: [
      reference(effect, "consume", "function consume", "consume"),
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
    ...effectFrame,
    execution: {
      demo: "effect",
      mode: "disconnect",
      line: find(effect, "if (!completed)")[0] ?? "",
    },
    section: "Lose the connection",
    title: "Keep a partial reply when the connection drops",
    explanation:
      "The connection closes halfway through a sentence. The HTTP reader can reach the end of the body without reporting an error. Marginalia treats a missing completion event as an interruption.",
    links: [
      {
        text: "Marginalia treats a missing completion event as an interruption",
        href: `${marginalia}/chatgptResponses.ts#L258-L268`,
      },
    ],
    implication:
      "If `completed` is still false, the app keeps the partial reply and flags it as incomplete. Before sending the question again, find out which connection failed. The server might still be generating the answer.",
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
    title: "Reconnect without asking the model twice",
    section: "Recover a reply",
    filename: "src/reconnect.ts",
    technology: "effect",
    snapshot: "day-04/11-recovery",
    lines: reconnect,
    execution: { demo: "reconnect", line: find(reconnect, "watch.pipe(show)")[0] ?? "" },
    explanation:
      "Your laptop loses Wi-Fi. In blah.chat, the server keeps generating and saves the reply to Convex. When you reconnect, the browser subscribes to the same message. Sending the question again could cost you a second model call.",
    implication:
      "The demo simulates both sides in memory. `Effect.forkChild` runs generation under the demo’s lifetime, so closing the first subscription leaves it running. `SubscriptionRef.changes` gives the next subscriber the latest reply, then each update. Restarting the demo clears that state.",
    links: [
      {
        text: "the server keeps generating",
        href: `${blah}/packages/backend/convex/chat.ts#L550-L595`,
      },
      {
        text: "saves the reply to Convex",
        href: `${blah}/packages/backend/convex/generation.ts#L1017-L1035`,
      },
      {
        text: "the browser subscribes",
        href: `${blah}/apps/web/src/hooks/useCacheSync.ts#L198-L215`,
      },
    ],
    focus: find(reconnect, "SubscriptionRef.changes", "Effect.forkChild", "watch.pipe"),
    references: [
      reference(reconnect, "Effect.forkChild", "Effect.forkChild", "forkChild"),
      reference(reconnect, "SubscriptionRef.changes", "SubscriptionRef.changes", "changes"),
    ],
    docs: [api("SubscriptionRef", "changes"), api("Effect", "forkChild")],
  },
  {
    title: "Keep the failed reply when you retry",
    section: "Recover a reply",
    filename: "src/retry.ts",
    technology: "effect",
    snapshot: "day-04/11-recovery",
    lines: retry,
    execution: { demo: "retry", line: find(retry, "yield* waitForRetry")[0] ?? "" },
    explanation:
      "This time the provider failed. Reconnecting can only bring back the unfinished reply. In blah.chat, pressing Retry creates a second reply to the same question. The model can start from scratch without overwriting what you’ve read.",
    implication:
      "`Effect.match` keeps the text each attempt produced, even on failure. Only a failed attempt reaches `waitForRetry`. The demo simulates a click after two seconds. The next attempt starts with an empty string and its own ID.",
    links: [
      {
        text: "pressing Retry",
        href: `${blah}/apps/web/src/components/chat/MessageActions.tsx#L168-L178`,
      },
      {
        text: "creates a second reply",
        href: `${blah}/packages/backend/convex/chat.ts#L1356-L1415`,
      },
    ],
    focus: find(
      retry,
      "let text",
      "Effect.match",
      "onFailure",
      "yield* waitForRetry",
      "yield* attempt",
    ),
    references: [
      reference(retry, "Effect.match", "Effect.match", "match"),
      reference(retry, "waitForRetry", "yield* waitForRetry", "waitForRetry"),
    ],
    docs: [api("Effect", "match"), api("Stream", "runForEach")],
  },
  {
    title: "Switch providers only before the first word",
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
      "If a provider is unavailable before any text appears, Marginalia tries another model. Once the reader has seen a few words, switching could splice two different answers together.",
    links: [
      { text: "Marginalia tries another model", href: `${marginalia}/answerStream.ts#L33-L108` },
    ],
    implication:
      "`Stream.onFirst` records when the first text arrives. Until then, `Stream.catchIf` turns an availability error into an empty stream. `Stream.orElseIfEmpty` starts the backup unless the user pressed Stop.",
    focus: find(fallbackEffect, "Stream.onFirst", "Stream.catchIf", "Stream.orElseIfEmpty"),
    references: ["onFirst", "catchIf", "orElseIfEmpty"].map((symbol) =>
      reference(fallbackEffect, `Stream.${symbol}`, `Stream.${symbol}`, symbol),
    ),
    docs: [
      {
        label: "Marginalia: failure after text arrives",
        href: `${marginalia}/answerStream.ts#L143-L192`,
        icon: "/walkthrough/github.svg",
      },
      api("Stream", "fromAsyncIterable"),
      api("Stream", "catchIf"),
      api("Stream", "orElseIfEmpty"),
    ],
  },
];
