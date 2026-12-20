import type { EventSourceMessage } from "eventsource-parser/stream";
import { pause } from "./playback.ts";
import type { FramingStep } from "./playback.ts";
import { events } from "./protocol.ts";
import { readReply } from "./reply/read.ts";
import { scriptedResponse } from "./script.ts";

export async function showEvents(
  emit: (line: string) => void,
  signal: AbortSignal,
  delay: number,
  display?: (step: FramingStep) => void,
) {
  const source = scriptedResponse(
    "success",
    signal,
    () => {},
    Math.min(delay, 150),
  );
  let count = 0;
  let answer = "";
  let data = "";
  const show = (status: string) => {
    display?.({
      label: `Event ${count}`,
      previous: "",
      incoming: data,
      answer,
      status,
    });
  };
  const reader = events(source)
    .pipeThrough(
      new TransformStream<EventSourceMessage, EventSourceMessage>({
        async transform(event, controller) {
          count++;
          data = event.data;
          emit(`Event ${count}: ${data}`);
          show("reader.read → decode");
          await pause(signal, delay);
          controller.enqueue(event);
          await pause(signal, delay);
        },
      }),
    )
    .getReader();
  await readReply(reader, signal, (text) => {
    answer += text;
    show(`append(${JSON.stringify(text)})`);
    emit(`Chat: ${answer}`);
  });
  show("Reply complete");
  emit("Reply complete");
}
