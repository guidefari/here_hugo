import { events, parseTooSoon } from "./protocol.ts";
import { scriptedResponse } from "./script.ts";
import { readReply } from "./reply/read.ts";

export interface FramingStep {
  readonly read: number;
  readonly previous: string;
  readonly incoming: string;
  readonly answer: string;
  readonly status: string;
}

export async function showReads(
  emit: (line: string) => void,
  signal: AbortSignal,
  delay = 1400,
  display?: (step: FramingStep) => void,
) {
  const source = scriptedResponse(
    "success",
    signal,
    () => {},
    Math.min(delay, 250),
  );
  if (!source.body) throw new Error("Missing response body");
  const decoder = new TextDecoder();
  let pending = "";
  let answer = "";
  let read = 0;
  const update = (status: string, incoming = "") =>
    display?.({ read, previous: pending, incoming, answer, status });
  const pause = async () => {
    signal.throwIfAborted();
    await new Promise<void>((resolve) => {
      const timer = setTimeout(finish, delay);
      function finish() {
        clearTimeout(timer);
        signal.removeEventListener("abort", finish);
        resolve();
      }
      signal.addEventListener("abort", finish, { once: true });
    });
    signal.throwIfAborted();
  };
  const body = source.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      async transform(bytes, controller) {
        signal.throwIfAborted();
        const text = decoder.decode(bytes, { stream: true });
        read++;
        if (read === 1) {
          try {
            parseTooSoon(text);
          } catch (error) {
            if (!(error instanceof SyntaxError)) throw error;
            emit(`JSON.parse(${JSON.stringify(text.slice(6))}) → SyntaxError`);
            update("JSON.parse → SyntaxError: incomplete JSON", text.slice(6));
            await pause();
          }
        }
        const combined = pending + text;
        const end = combined.indexOf("\r\n\r\n");
        update(
          end < 0
            ? "SSE parser: waiting for a blank line"
            : "SSE parser: blank line found",
          end < 0 ? text : text.slice(0, end - pending.length),
        );
        emit(`Read ${read}: ${text.replaceAll("\r\n\r\n", " ↵↵ ").trimEnd()}`);
        await pause();
        pending = combined.split("\r\n\r\n").at(-1) ?? "";
        controller.enqueue(bytes);
        if (end >= 0) await pause();
      },
    }),
  );
  const reader = events(new Response(body)).getReader();
  await readReply(reader, signal, (text) => {
    answer += text;
    update(pending ? "Next message started" : "Message received");
    emit(`  → Text: ${JSON.stringify(text)}`);
  });
  update("Reply complete");
  emit("  → Reply complete");
}
