import { events } from "./protocol.ts";
import { readReply } from "./reply/read.ts";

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
  const request = new AbortController();
  const requestSignal = AbortSignal.any([signal, request.signal]);
  try {
    requestSignal.throwIfAborted();
    const response = await open(requestSignal);
    const reader = events(response).getReader();
    await readReply(reader, requestSignal, (text) => {
      answer += text;
      emit(answer);
    });
    return { status: "completed", answer };
  } catch (cause) {
    if (signal.aborted) return { status: "stopped", answer };
    const message = cause instanceof Error ? cause.message : "Reply failed";
    return { status: "failed", answer, message };
  } finally {
    request.abort();
  }
}
