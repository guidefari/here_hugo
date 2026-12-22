import { Effect, Schema } from "effect";
import { LabelDirectory, LabelLibrary } from "../shared/labels";

const decodeLibrary = Schema.decodeUnknownEffect(Schema.fromJsonString(LabelLibrary));
const decodeDirectory = Schema.decodeUnknownEffect(Schema.fromJsonString(LabelDirectory));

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
    return yield* decodeLibrary(body);
  });
}

export function readLabelDirectory(send: typeof window.fetch = fetch) {
  return Effect.gen(function* () {
    const response = yield* Effect.tryPromise((signal) =>
      send("/api/listening/labels?view=directory", {
        signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
      }),
    );
    if (!response.ok) {
      return yield* Effect.fail({ status: response.status });
    }
    const body = yield* Effect.tryPromise(() => response.text());
    return yield* decodeDirectory(body);
  });
}

export function readLabelDetail(name: string, send: typeof window.fetch = fetch) {
  return Effect.gen(function* () {
    const response = yield* Effect.tryPromise((signal) =>
      send(`/api/listening/labels?${new URLSearchParams({ label: name })}`, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
      }),
    );
    if (!response.ok) {
      return yield* Effect.fail({ status: response.status });
    }
    const body = yield* Effect.tryPromise(() => response.text());
    return yield* decodeLibrary(body);
  });
}
