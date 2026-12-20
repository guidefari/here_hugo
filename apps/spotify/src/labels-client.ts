import { Effect, Schema } from "effect";
import { LabelLibrary } from "../shared/labels";

export function readLabels(send: typeof window.fetch = fetch) {
  return Effect.gen(function* () {
    const response = yield* Effect.tryPromise((signal) =>
      send("/api/listening/labels", {
        cache: "no-store",
        signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
      }),
    );
    if (!response.ok) {
      return yield* Effect.fail({ status: response.status });
    }
    const body = yield* Effect.tryPromise(() => response.text());
    return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(LabelLibrary))(body);
  });
}
