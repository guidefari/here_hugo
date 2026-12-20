export type Mode = "success" | "stop" | "disconnect";

const frame = (value: unknown) => `data: ${JSON.stringify(value)}\r\n\r\n`;
const encoder = new TextEncoder();
const first = frame({ type: "delta", text: "On weekdays," });
const second = frame({ type: "delta", text: " the café closes" });
const prefix = encoder.encode(first + second);
const split =
  encoder.encode(first + second.slice(0, second.indexOf("é"))).length + 1;

export function chunks(mode: Mode): readonly Uint8Array[] {
  const parts = [
    prefix.slice(0, 13),
    prefix.slice(13, split),
    prefix.slice(split),
  ];
  if (mode === "stop") return parts.slice(0, 2);
  if (mode === "success") {
    parts.push(
      encoder.encode(
        frame({ type: "delta", text: " at 6 pm." }) +
          frame({ type: "completed" }),
      ),
    );
  }
  return parts;
}

export const intervalMs = 900;

export function scriptedResponse(
  mode: Mode,
  signal: AbortSignal,
  closed: () => void,
  delay = intervalMs,
) {
  const parts = chunks(mode);
  let index = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let settlePull: (() => void) | undefined;
  let finished = false;
  let abort = () => {};
  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    settlePull?.();
    settlePull = undefined;
    signal.removeEventListener("abort", abort);
    closed();
  };
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      abort = () => {
        finish();
        controller.error(signal.reason);
      };
      if (signal.aborted) abort();
      else signal.addEventListener("abort", abort, { once: true });
    },
    pull(controller) {
      return new Promise<void>((resolve) => {
        settlePull = resolve;
        if (index === parts.length && mode !== "disconnect") return;
        timer = setTimeout(() => {
          if (!finished) {
            const part = parts[index++];
            if (part) controller.enqueue(part);
            else {
              finish();
              controller.close();
            }
          }
          resolve();
          settlePull = undefined;
        }, delay);
      });
    },
    cancel() {
      finish();
    },
  });
  return new Response(body, {
    headers: { "content-type": "text/event-stream" },
  });
}
