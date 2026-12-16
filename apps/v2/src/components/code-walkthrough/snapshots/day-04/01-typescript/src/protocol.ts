import { EventSourceParserStream } from "eventsource-parser/stream";
import type { EventSourceMessage } from "eventsource-parser/stream";

export type ReplyEvent =
  | { readonly type: "delta"; readonly text: string }
  | { readonly type: "completed" }
  | { readonly type: "failed"; readonly message: string };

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
  if (typeof value !== "object" || value === null || !("type" in value)) {
    throw new Error("Invalid reply event");
  }
  if (value.type === "completed") return { type: "completed" };
  if (
    value.type === "delta" &&
    "text" in value &&
    typeof value.text === "string"
  ) {
    return { type: "delta", text: value.text };
  }
  if (
    value.type === "failed" &&
    "message" in value &&
    typeof value.message === "string"
  ) {
    return { type: "failed", message: value.message };
  }
  throw new Error("Invalid reply event");
}
