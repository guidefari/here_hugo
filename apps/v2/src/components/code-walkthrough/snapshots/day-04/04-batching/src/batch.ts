import { Effect, Stream } from "effect";
import { deltas } from "./simulation.ts";

export const sendBatches = (emit: (line: string) => void) =>
  deltas(emit).pipe(
    Stream.groupedWithin(3, "1 second"),
    Stream.scan(
      () => "",
      (answer, batch) => answer + batch.join(""),
    ),
    Stream.drop(1),
    Stream.runForEach((answer) => Effect.sync(() => emit(`saved: ${answer}`))),
  );
