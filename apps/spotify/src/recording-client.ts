import { Effect, Match, Schema } from "effect";
import { RecordingPage } from "../shared/recording";

export const RecordingState = Schema.Union([
  Schema.Struct({ status: Schema.Literals(["loading", "syncing", "unavailable", "failed"]) }),
  Schema.Struct({ status: Schema.Literal("ready"), page: RecordingPage }),
]);

export function readRecording(id: string, send: typeof window.fetch = fetch) {
  return Effect.tryPromise((signal) =>
    send(`/api/listening/recording?${new URLSearchParams({ id })}`, {
      cache: "no-store",
      signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
    }),
  ).pipe(
    Effect.flatMap((response) =>
      Match.value(response.status).pipe(
        Match.when(200, () =>
          Effect.tryPromise(() => response.text()).pipe(
            Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(RecordingPage))),
            Effect.map((page) => RecordingState.make({ status: "ready", page })),
          ),
        ),
        Match.when(404, () => Effect.succeed(RecordingState.make({ status: "unavailable" }))),
        Match.when(503, () => Effect.succeed(RecordingState.make({ status: "syncing" }))),
        Match.orElse((status) => Effect.fail({ status })),
      ),
    ),
  );
}
