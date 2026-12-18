import typescriptSource from "./snapshots/day-04/01-typescript/src/consume.ts?raw";
import effectSource from "./snapshots/day-04/02-effect/src/consume.ts?raw";
import protocolSource from "./snapshots/day-04/01-typescript/src/protocol.ts?raw";
import type { SourceFrame, SourceLine } from "./compile";

const lines = (prefix: string, source: string): ReadonlyArray<SourceLine> =>
  source
    .trimEnd()
    .split("\n")
    .map((text, index) => ({ id: `${prefix}-${index}`, text }));
const plain = lines("http-ts", typescriptSource);
const effect = lines("http-effect", effectSource);
const protocol = lines("http-protocol", protocolSource);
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
];

export const httpFrames: ReadonlyArray<SourceFrame> = [
  {
    section: "Stream an answer",
    title: "Streaming HTTP responses",
    filename: "",
    explanation:
      "When you ask an LLM a question, you can start reading the first sentence while the model is still writing the next one. How does the chat app do that?",
    implication:
      "The server sends pieces of the answer in a single HTTP response. If we call `response.text()`, we wait for the entire body. Instead, we’ll read `response.body` as a stream and update the chat as each piece arrives, first in TypeScript and then with Effect.",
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
      "Our server sends server-sent events (SSE). Each carries a piece of text (a delta), a completion notice or an error. One read might contain two events or end halfway through the “é” in “café”.",
    implication:
      "`TextDecoderStream` puts the characters together. `EventSourceParserStream` finds the boundaries between events. Only then can we parse the JSON. Both versions use this code. The playground serves the same scripted reply over HTTP.",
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
      "`reader.read` waits for one event. Each delta adds a few words to `answer`. We can show “On weekdays,” before we know the closing time.",
    implication:
      "Once we receive `completed`, we can return the answer. The `finally` block cancels the reader and releases its lock even if the server keeps the connection open.",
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
      "`Stream.fromReadableStream` turns the browser’s stream into an Effect stream. Read the `.pipe` from top to bottom. `Stream.mapEffect` decodes each message. `Stream.takeUntil` lets the completion event through, then stops.",
    implication:
      "`Stream.runForEach` runs the pipeline and updates the answer as each delta arrives. We no longer call `read` in a loop or release the reader ourselves.",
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
      "You press Stop after “On weekdays,”. `AbortSignal.any` lets either the Stop button or our cleanup code abort the fetch, even while we wait for more text.",
    implication:
      "`throwIfAborted` checks the signal on either side of each read. We keep the words already on screen and mark the answer as stopped.",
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
      "`Effect.acquireUseRelease` aborts the request when the program exits. That stops our client from reading. Whether the provider also stops generating or billing depends on its API.",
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
      "The server closes the response after “On weekdays, the café closes”. `reader.read` says `done`. That means there are no more bytes. We never got the `completed` event.",
    implication:
      "We keep the partial answer and show an error. If the provider sends a `failed` event, we can show its reason. A broken connection can also cause the read itself to fail.",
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
      "Effect can finish reading the stream without an error even when the answer is incomplete. That’s why we check `completed` after the last event.",
    implication:
      "If it’s false, we return the partial text with an error. Retrying automatically could start a different answer or repeat the words already on screen.",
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
];
