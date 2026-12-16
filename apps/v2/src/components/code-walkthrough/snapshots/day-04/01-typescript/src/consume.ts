import { decode, events } from "./protocol.ts";
import type { EventSourceMessage } from "eventsource-parser/stream";

export type OpenReply = (signal: AbortSignal) => Promise<Response>;
export type Outcome =
  | { readonly status: "completed"; readonly answer: string }
  | { readonly status: "stopped"; readonly answer: string }
  | {
      readonly status: "failed";
      readonly answer: string;
      readonly message: string;
    };

export async function consume(
  open: OpenReply,
  emit: (answer: string) => void,
  signal: AbortSignal,
): Promise<Outcome> {
  let answer = "";
  const lifetime = new AbortController();
  const requestSignal = AbortSignal.any([signal, lifetime.signal]);
  let reader: ReadableStreamDefaultReader<EventSourceMessage> | undefined;
  try {
    requestSignal.throwIfAborted();
    const response = await open(requestSignal);
    reader = events(response).getReader();
    while (true) {
      requestSignal.throwIfAborted();
      const next = await reader.read();
      requestSignal.throwIfAborted();
      if (next.done) throw new Error("Unexpected EOF before completed");
      const event = decode(next.value);
      if (event.type === "failed") throw new Error(event.message);
      if (event.type === "completed") return { status: "completed", answer };
      answer += event.text;
      emit(answer);
    }
  } catch (cause) {
    if (signal.aborted) return { status: "stopped", answer };
    const message = cause instanceof Error ? cause.message : "Reply failed";
    return { status: "failed", answer, message };
  } finally {
    lifetime.abort();
    if (reader) {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  }
}
