import type { EventSourceMessage } from "eventsource-parser/stream";
import { decode } from "./events.ts";

export async function readReply(
  reader: ReadableStreamDefaultReader<EventSourceMessage>,
  signal: AbortSignal,
  append: (text: string) => void,
) {
  try {
    while (true) {
      signal.throwIfAborted();
      const next = await reader.read();
      signal.throwIfAborted();
      if (next.done) throw new Error("Unexpected EOF before completed");
      const event = decode(next.value);
      if (event.type === "failed") throw new Error(event.message);
      if (event.type === "completed") return;
      append(event.text);
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
