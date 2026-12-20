import { Effect, Schema, Stream } from "effect";

const decode = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.String));

export const reconnect = Effect.fnUntraced(function* (
  request: (
    method: string,
    path: string,
    signal: AbortSignal,
  ) => Promise<Response>,
  log: (line: string) => void,
) {
  const path = "/replies/1";
  const send = (method: string) =>
    Effect.tryPromise((signal) => request(method, path, signal));
  const accepted = yield* send("POST");
  if (accepted.status !== 202)
    return yield* Effect.fail(`POST: HTTP ${accepted.status}`);

  const watch = Stream.unwrap(
    send("GET").pipe(
      Effect.map(({ body, status }) =>
        status === 200 && body
          ? Stream.fromReadableStream({ evaluate: () => body, onError: String })
          : Stream.fail(`GET: HTTP ${status}`),
      ),
    ),
  ).pipe(
    Stream.decodeText(),
    Stream.splitLines,
    Stream.mapEffect((line) => decode(line)),
  );
  const show = Stream.runForEach((text: string) =>
    Effect.sync(() => log(`Screen: ${text}`)),
  );

  yield* watch.pipe(Stream.take(1), show);
  log("Browser offline");
  yield* Effect.sleep("2 seconds");
  log("Reconnected to the same reply");
  yield* watch.pipe(show);
});
