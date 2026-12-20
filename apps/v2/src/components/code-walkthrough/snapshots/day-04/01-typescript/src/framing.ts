import { events } from "./protocol.ts";
import { scriptedResponse } from "./script.ts";
import { readReply } from "./reply/read.ts";

export async function showReads(
  emit: (line: string) => void,
  signal: AbortSignal,
  delay?: number,
) {
  const source = scriptedResponse("success", signal, () => {}, delay);
  if (!source.body) throw new Error("Missing response body");
  const decoder = new TextDecoder();
  emit("↵↵ marks a blank line");
  let read = 0;
  const body = source.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(bytes, controller) {
        const text = decoder.decode(bytes, { stream: true });
        emit(
          `Read ${++read}: ${text.replaceAll("\r\n\r\n", " ↵↵ ").trimEnd()}`,
        );
        controller.enqueue(bytes);
      },
    }),
  );
  const reader = events(new Response(body)).getReader();
  await readReply(reader, signal, (text) =>
    emit(`  → Text: ${JSON.stringify(text)}`),
  );
  emit("  → Reply complete");
}
