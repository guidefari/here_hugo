import { EventSourceParserStream } from "eventsource-parser/stream";
import type { EventSourceMessage } from "eventsource-parser/stream";
import { Schema } from "effect";
import { ReplyEvent } from "./reply/events.ts";

export function events(response: Response) {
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

export function decode(event: EventSourceMessage): ReplyEvent {
  const value: unknown = JSON.parse(event.data);
  return Schema.decodeUnknownSync(ReplyEvent)(value);
}
