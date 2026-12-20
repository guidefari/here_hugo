import typescriptSource from "./snapshots/day-04/01-typescript/src/reply/read.ts?raw";
import effectSource from "./snapshots/day-04/02-effect/src/reply/read.ts?raw";
import protocolSource from "./snapshots/day-04/01-typescript/src/protocol.ts?raw";
import fallbackEffectSource from "./snapshots/day-04/10-fallback/src/reply/fallback.ts?raw";
import reconnectSource from "./snapshots/day-04/11-recovery/src/reconnect.ts?raw";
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
const api = (module: string, symbol: string, anchor = symbol) => ({
  label: `${module}.${symbol}`,
  href: `https://effect.website/docs/v4/api/effect/${module}/#${anchor}`,
  icon: "/walkthrough/effect.svg",
});
const plainFrame = {
  section: "Stream an answer",
  technology: "typescript",
  snapshot: "day-04/01-typescript",
  group: "http-typescript",
  filename: "src/reply/read.ts",
  lines: plain,
} satisfies Partial<SourceFrame>;
const effectFrame = {
  section: "Stream an answer",
  technology: "effect",
  snapshot: "day-04/02-effect",
  group: "http-effect",
  filename: "src/reply/read.ts",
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
  "flattenTake",
  "replyEvents",
  "make",
  "void",
  "runForEach",
  "acquireUseRelease",
  "tryPromise",
  "runPromiseExit",
  "discriminatorsExhaustive",
  "concat",
  "fail",
  "incomplete",
  "readReply",
  "append",
  "answer",
  "emit",
  "Providers",
  "openReply",
  "Service",
  "Unavailable",
  "ReplyFailed",
  "fromAsyncIterable",
  "catchTag",
  "unwrap",
  "forkIn",
  "cached",
  "Replies",
  "watch",
  "start",
];

export const httpFrames: ReadonlyArray<SourceFrame> = [
  {
    section: "Stream an answer",
    title: "How does a chatbot stream a reply?",
    figure: {
      src: "/walkthrough/day04-request.svg",
      alt: "The question travels from browser to server to provider. Each piece of the answer travels back through the server.",
      width: 400,
      height: 100,
    },
    filename: "",
    explanation:
      "You ask a chatbot, “What time does the café close on weekdays?” The reply appears a few words at a time. How does the app display those words while the model is still generating the answer?",
    implication:
      "Your browser sends the question to the app’s server. The server asks an AI provider for an answer. The provider sends the text a few words at a time in one HTTP response. If the server calls `response.text()`, it waits for the whole answer. Reading `response.body` lets it pass each piece along to your browser.",
    lines: [],
    focus: [],
  },
  {
    section: "Stream an answer",
    title: "When is it safe to call JSON.parse?",
    execution: {
      demo: "framing",
      line: find(protocol, "new EventSourceParserStream")[0] ?? "",
    },
    technology: "typescript",
    snapshot: "day-04/01-typescript",
    filename: "src/protocol.ts",
    lines: protocol,
    focus: find(
      protocol,
      "JSON.parse(json)",
      "response.body",
      ".pipeThrough",
      "EventSourceParserStream",
      "TextDecoderStream",
    ),
    explanation:
      "The provider sends “On weekdays,” as JSON. Try parsing the first read. Even after you remove the data: prefix, all you have is the start of an object.",
    prose: [
      {
        id: "unfinished-json",
        text: "The next read finishes that object and starts another. How does the server know where to stop?",
      },
    ],
    implication:
      "The provider puts a blank line after each server-sent event (SSE). Like Bhekani’s reader in Marginalia, this code uses `TextDecoderStream` to turn bytes into text. `EventSourceParserStream` hands over the first event at the blank line and keeps the unfinished part for the next read.",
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
    execution: {
      demo: "reply",
      line: find(plain, "append(event.text)")[0] ?? "",
    },
    title: "Show the answer as it arrives",
    explanation:
      "The browser already shows “On weekdays,”. The next event contains just “ the café closes”. If the browser replaces the answer with that text, the first two words disappear.",
    prose: [
      {
        id: "append-delta",
        text: "`reader.read` now gives the server one complete event. `decode` checks the JSON inside it. A delta contains only the new words, so `append` adds them to the end of the reply.",
      },
    ],
    implication:
      "When the provider sends `completed`, the loop returns immediately. The app can show the full answer even if the provider leaves the connection open.",
    focus: find(
      plain,
      "reader.read()",
      "decode(next.value)",
      'event.type === "completed"',
      "append(event.text)",
    ),
    references: [
      reference(plain, "reader.read", "await reader.read()", "read"),
      reference(plain, "decode", "decode(next.value)", "decode"),
      reference(plain, "append", "append(event.text)", "append"),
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
    execution: {
      demo: "effect",
      mode: "disconnect",
      line: find(effect, "Stream.flattenTake")[0] ?? "",
    },
    title: "How can the app tell if the reply was cut short?",
    explanation:
      "The provider’s HTTP response ends after “On weekdays, the café closes”. The server sees no network error, but the closing time is missing. Marginalia checks for a final message from the provider. In this example, that message is called `completed`.",
    links: [
      {
        text: "Marginalia checks for a final message",
        href: `${marginalia}/chatgptResponses.ts#L218-L228`,
      },
      { text: "reports an incomplete reply", href: `${marginalia}/chatgptResponses.ts#L258-L268` },
    ],
    prose: [
      {
        id: "text-stream",
        text: "The app’s server passes the response to `readReply`. It sends each string to the browser and marks the answer complete only when the stream ends successfully.",
      },
      {
        id: "messages",
        text: "`replyEvents` decodes the provider’s messages. `Match.discriminatorsExhaustive` gives each message a handler. If the provider sends `failed`, `Effect.fail` tells the server the reply failed.",
      },
      {
        id: "complete-reply",
        text: "For each `delta`, `Array.make` puts the text in a batch of one. `Stream.flattenTake` emits the strings in each batch. When `completed` arrives, it sees `Exit.void` and ends the stream immediately.",
      },
      {
        id: "partial-reply",
        text: "`Stream.concat` puts a second stream, `incomplete`, after the provider’s messages. If the response ends before `completed`, the reader asks that second stream for the next message. `Stream.fail` makes that first read fail.",
      },
    ],
    implication:
      "Marginalia reports an incomplete reply. The UI can keep the text it already has. Only `readReply` needs to know what `completed` means.",
    focus: find(effect, "Stream.concat", "delta:", "completed:", "failed:", "Stream.flattenTake"),
    references: [
      reference(effect, "Stream.concat", "Stream.concat", "concat"),
      reference(effect, "incomplete", "const incomplete", "incomplete"),
      reference(effect, "readReply", "const readReply", "readReply"),
      reference(effect, "replyEvents", "Stream.concat", "replyEvents"),
      reference(effect, "Stream.fail", "const incomplete", "fail"),
      reference(
        effect,
        "Match.discriminatorsExhaustive",
        "Match.discriminatorsExhaustive",
        "discriminatorsExhaustive",
      ),
      reference(effect, "Effect.fail", "failed:", "fail"),
      reference(effect, "Array.make", "delta:", "make"),
      reference(effect, "Exit.void", "completed:", "void"),
      reference(effect, "Stream.flattenTake", "Stream.flattenTake", "flattenTake"),
    ],
    docs: [
      api("Match", "discriminatorsExhaustive"),
      api("Stream", "fail"),
      api("Stream", "concat"),
      api("Stream", "flattenTake"),
      api("Exit", "void"),
      api("Array", "make"),
      api("Effect", "fail"),
    ],
  },
  {
    title: "Switch providers only before the first word",
    section: "Switch providers",
    filename: "src/reply/fallback.ts",
    technology: "effect",
    snapshot: "day-04/10-fallback",
    lines: fallbackEffect,
    execution: {
      demo: "effect",
      mode: "fallback",
      line: find(fallbackEffect, "Effect.catchTag")[0] ?? "",
    },
    explanation:
      "The first model writes “On weekdays, the café closes” and disconnects. A second model might start again with “The café closes”. Marginalia tries another model only before the first one sends any text.",
    links: [
      { text: "Marginalia tries another model", href: `${marginalia}/answerStream.ts#L33-L108` },
    ],
    prose: [
      {
        id: "provider-contract",
        text: "`openReply` waits for the first piece of text. Once it arrives, the service returns a stream that includes those first words.",
      },
      {
        id: "open-reply",
        text: "The outer Effect can fail with `Unavailable` if the provider goes offline or sends no text. `Effect.catchTag` tries the backup only for that error. A rejected API key, for example, gives the app `ReplyFailed` immediately.",
      },
      {
        id: "read-reply",
        text: "The inner stream can only fail with `ReplyFailed`. By the time the app reads it, the fallback decision is over. If the connection drops, the app keeps the partial answer.",
      },
    ],
    implication:
      "`Providers` is a `Context.Service`. Its Layer in src/effect.ts handles the first read and cancellation. `Stream.unwrap` gives the caller one stream and provides the scope that keeps the connection alive while it’s in use.",
    focus: find(
      fallbackEffect,
      "Stream.Stream<string",
      "Unavailable |",
      'openReply("primary',
      "Effect.catchTag",
    ),
    references: [
      reference(fallbackEffect, "openReply", "readonly openReply", "openReply"),
      reference(fallbackEffect, "Unavailable", "Unavailable |", "Unavailable"),
      reference(fallbackEffect, "ReplyFailed", "Stream.Stream<string", "ReplyFailed"),
      reference(fallbackEffect, "Effect.catchTag", "Effect.catchTag", "catchTag"),
      reference(fallbackEffect, "Providers", "class Providers", "Providers"),
      reference(fallbackEffect, "Context.Service", "Context.Service", "Service"),
      reference(fallbackEffect, "Stream.unwrap", "Stream.unwrap", "unwrap"),
    ],
    docs: [
      {
        label: "Marginalia: failure after text arrives",
        href: `${marginalia}/answerStream.ts#L143-L192`,
        icon: "/walkthrough/github.svg",
      },
      api("Context", "Service", "Service-variable"),
      api("Layer", "succeed"),
      api("Effect", "catchTag"),
      api("Stream", "unwrap"),
    ],
  },
  {
    title: "Reconnect without asking the model twice",
    figure: {
      src: "/walkthrough/day04-reconnect.svg",
      alt: "One POST starts generation. The first GET disconnects. The server keeps saving text. A second GET catches up with the same reply.",
      width: 400,
      height: 142,
    },
    section: "Recover a reply",
    filename: "src/reconnect.ts",
    technology: "effect",
    snapshot: "day-04/11-recovery",
    lines: reconnect,
    execution: { demo: "reconnect", line: find(reconnect, "watch.pipe(show)")[0] ?? "" },
    explanation:
      "Your laptop loses Wi-Fi mid-reply. How can the browser catch up without asking the model twice?",
    prose: [
      {
        id: "saved-reply",
        text: "In blah.chat, the server keeps generating and saves the reply to Convex. When Wi-Fi returns, the browser subscribes to the same message in that database.",
      },
      {
        id: "start-once",
        text: "Here `Replies` handles one reply. `start` sends POST /replies/1. The server starts generation once and returns HTTP 202.",
      },
      {
        id: "watch-again",
        text: "`watch` sends GET /replies/1. `Stream.take(1)` disconnects after one update. Reading `watch` again replaces the text on screen with the latest saved answer, then each update.",
      },
      {
        id: "end-subscription",
        text: "If the connection ends before the server marks the reply done, the HTTP Layer reports `ReplyFailed`.",
      },
    ],
    implication:
      "Play calls the handlers directly. Node uses HTTP. Both store the reply in memory until the server stops.",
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
    focus: find(reconnect, "yield* start", "watch.pipe"),
    references: [
      reference(reconnect, "Replies", "const Replies", "Replies"),
      reference(reconnect, "start", "readonly start", "start"),
      reference(reconnect, "watch", "readonly watch", "watch"),
      reference(reconnect, "ReplyFailed", "readonly watch", "ReplyFailed"),
      reference(reconnect, "Stream.take(1)", "Stream.take", "take"),
    ],
    docs: [api("Stream", "take"), api("Stream", "runForEach"), api("SubscriptionRef", "changes")],
  },
];
