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
  "ReplyFailed",
  "completed",
  "answer",
];

export const httpFrames: ReadonlyArray<SourceFrame> = [
  {
    section: "Stream an answer",
    title: "When is an answer finished?",
    filename: "",
    explanation:
      "A user asks an LLM a question. We want to show the answer as text arrives, not wait for the whole response.",
    implication:
      "Then they press Stop. Or the server closes the response halfway through. Keep the text already shown, but do not label a partial answer as completed.",
    points: [
      "Success: append text deltas until the server sends completed.",
      "Stop: cancel the request and keep the partial answer.",
      "Disconnect: report failure if the response ends before completed.",
    ],
    lines: [],
    focus: [],
  },
  {
    section: "Stream an answer",
    title: "Decode bytes and frame SSE events in both versions",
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
      "A network chunk is not an event. One chunk can end halfway through café, halfway through a JSON value, or contain several SSE events. `TextDecoderStream` joins split UTF-8 characters; `EventSourceParserStream` frames complete SSE messages.",
    implication:
      "Both versions use this same framing pipeline, then decode each JSON payload as delta, completed or failed. The inline run scripts the response body; the runnable snapshots use the same bytes over a real loopback Node HTTP server.",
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
    title: "Append each delta until completed",
    explanation:
      "The user waits for the answer. `reader.read` waits for the next framed message. Decode it, append each delta to `answer`, and emit the cumulative text: Hello, Hello café, Hello café ☕.",
    implication:
      "Only completed returns success. The finally block aborts the request, cancels the reader and releases its lock, even if the server keeps the connection open after that event.",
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
    title: "Consume deltas with Stream.runForEach",
    explanation:
      "The user waits for the same answer. `Stream.fromReadableStream` reads the same framed messages. `Stream.mapEffect` decodes each payload; `Stream.runForEach` appends and emits each delta.",
    implication:
      "`Stream.takeUntil` includes the completed event, then stops reading and cancels the reader. We still require that event before returning success. Effect owns the reader lifecycle; our code still owns what completed means.",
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
    title: "Cancel fetch and the reader when the user presses Stop",
    explanation:
      "The user presses Stop after Hello. `AbortSignal.any` combines the caller’s signal with the request lifetime. That signal reaches fetch, so cancellation also interrupts a pending body read.",
    implication:
      "`throwIfAborted` checks before and after each read. The catch block returns stopped with Hello, not failed or completed. The finally block cancels the reader and releases its lock on every exit.",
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
    title: "Interrupt the stream when the user presses Stop",
    explanation:
      "The user presses Stop after the same Hello. Pass their signal to `Effect.runPromiseExit`. Interruption stops the stream, whose reader cleanup cancels the body.",
    implication:
      "`Effect.acquireUseRelease` also aborts the fetch lifetime on every exit, including interruption. At the outer boundary we translate that interruption into stopped and keep Hello. There is no handwritten reader loop or lock management.",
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
    title: "Reject EOF before completed",
    explanation:
      "The server sends Hello café, then closes without completed. A resolved `reader.read` with done does not prove that the LLM finished. We return failed with the partial answer.",
    implication:
      "An explicit failed event is different from EOF: it carries the provider’s error message. Both paths preserve Hello café and run cleanup. A broken transport rejects the read and follows the same failure path.",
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
    title: "Fail the stream if completed never arrived",
    explanation:
      "The server closes after the same Hello café. Stream termination alone is not enough: `completed` must be true. Otherwise we fail with `ReplyFailed` and keep the partial answer.",
    implication:
      "An explicit failed event fails during consumption with the provider’s message. Unexpected EOF fails after consumption. Reader cleanup and request cleanup run in both cases. Effect removes lifecycle bookkeeping, not the protocol’s completion rule.",
    focus: find(
      effect,
      "let completed",
      'event.type === "failed"',
      'event.type === "completed"',
      "if (!completed)",
      "Effect.catch",
      'status: "failed"',
    ),
    references: [
      reference(effect, "completed", "let completed = false", "completed"),
      reference(effect, "ReplyFailed", "class ReplyFailed", "ReplyFailed"),
    ],
    docs: [api("Stream", "runForEach"), api("Effect", "acquireUseRelease")],
  },
];
