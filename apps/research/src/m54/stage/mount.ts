import { Effect, Queue, Stream } from "effect";
import { Mount } from "effect/ui";
import { reportCrash } from "@here/telemetry";
import { StageReport, StageSettings } from "./settings";

export const EngineStage = Mount.makeStream(
  "EngineStage",
  { args: StageSettings.fields },
  (host: HTMLElement, initial, changes) =>
    Stream.callback<StageReport>(
      Effect.fnUntraced(
        function* (queue) {
          const { createScene } = yield* Effect.tryPromise(() => import("./scene"));
          const scene = yield* Effect.acquireRelease(
            Effect.try(() =>
              createScene(host, initial, (event) => Queue.offerUnsafe(queue, event)),
            ),
            ({ dispose }) => Effect.sync(dispose),
          );
          yield* Stream.runForEach(changes, (settings) =>
            Effect.sync(() => scene.apply(settings)),
          ).pipe(Effect.forkScoped);
        },
        (effect, queue) =>
          Effect.catch(effect, (error) =>
            Effect.sync(() => {
              reportCrash(new Error("M54 stage could not start", { cause: error }));
              Queue.offerUnsafe(queue, StageReport.Unavailable());
            }),
          ),
      ),
    ),
);
