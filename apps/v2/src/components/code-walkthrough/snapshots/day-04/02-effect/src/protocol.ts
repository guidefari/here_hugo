import { EventSourceParserStream } from "eventsource-parser/stream";
import type { EventSourceMessage } from "eventsource-parser/stream";
import { Schema } from "effect";

const ReplyEvent = Schema.Union([
  Schema.Struct({ type: Schema.Literal("delta"), text: Schema.String }),
  Schema.Struct({ type: Schema.Literal("completed") }),
  Schema.Struct({ type: Schema.Literal("failed"), message: Schema.String }),
]);
export type ReplyEvent = typeof ReplyEvent.Type;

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
