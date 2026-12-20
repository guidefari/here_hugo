import { EventSourceParserStream } from "eventsource-parser/stream";

export function parseTooSoon(firstRead: string): unknown {
  const json = firstRead.replace(/^data: /, "");
  return JSON.parse(json);
}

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
