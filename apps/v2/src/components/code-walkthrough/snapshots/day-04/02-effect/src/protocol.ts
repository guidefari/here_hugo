import { EventSourceParserStream } from "eventsource-parser/stream";
import type { EventSourceMessage } from "eventsource-parser/stream";
import { Effect, Schema, Stream } from "effect";
import { ReplyEvent, ReplyFailed } from "./reply/events.ts";

export const failure = (cause: unknown) =>
  new ReplyFailed({
    message: cause instanceof Error ? cause.message : "Reply failed",
  });

function events(response: Response) {
  if (!response.ok || !response.body) {
    throw new Error(`HTTP ${response.status}: no usable response`);
  }
  return response.body
    .pipeThrough(new TextDecoderStream("utf-8", { fatal: true }))
    .pipeThrough(
      new EventSourceParserStream({
        onError: "terminate",
        maxBufferSize: 64_000,
      }),
    );
}

function decode(event: EventSourceMessage): ReplyEvent {
  const value: unknown = JSON.parse(event.data);
  return Schema.decodeUnknownSync(ReplyEvent)(value);
}

export const replyEvents = (response: Response) =>
  Effect.try({ try: () => events(response), catch: failure }).pipe(
    Effect.map((source) =>
      Stream.fromReadableStream({ evaluate: () => source, onError: failure }),
    ),
    Stream.unwrap,
    Stream.mapEffect((message) =>
      Effect.try({ try: () => decode(message), catch: failure }),
    ),
  );
