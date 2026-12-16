import { Effect, Stream } from "effect";
import { analyticsEvents } from "./simulation.ts";

export const sendBatches = (emit: (line: string) => void) =>
  analyticsEvents(emit).pipe(
    Stream.groupedWithin(3, "1 second"),
    Stream.runForEach(
      Effect.fnUntraced(function* (batch) {
        emit(`sending [${batch.join(", ")}]`);
        yield* Effect.sleep("200 millis");
        emit(`saved ${batch.length} events`);
      }),
    ),
  );
