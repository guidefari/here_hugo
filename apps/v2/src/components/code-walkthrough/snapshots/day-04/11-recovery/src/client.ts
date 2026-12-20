import { Effect, Layer, Schema, Stream } from "effect";
import { Replies, reconnect as observe } from "./reconnect.ts";
import { ReplyFailed } from "./failure.ts";

const decode = Schema.decodeUnknownEffect(
  Schema.fromJsonString(
    Schema.Struct({ text: Schema.String, done: Schema.Boolean }),
  ),
);
const failure = (cause: unknown) => new ReplyFailed({ message: String(cause) });

export const reconnect = (
  request: (
    method: string,
    path: string,
    signal: AbortSignal,
  ) => Promise<Response>,
  log: (line: string) => void,
) => {
  const path = "/replies/1";
  const send = (method: string) =>
    Effect.tryPromise((signal) => request(method, path, signal));
  const start = send("POST").pipe(
    Effect.filterOrFail(
      (response) => response.status === 202,
      (response) => `POST: HTTP ${response.status}`,
    ),
    Effect.mapError(failure),
    Effect.asVoid,
  );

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
    Stream.mapError(failure),
    Stream.concat(Stream.fail(failure("Reply ended before completion"))),
    Stream.takeUntil((state) => state.done),
    Stream.map((state) => state.text),
  );
  return observe(log).pipe(
    Effect.provide(Layer.succeed(Replies, { start, watch })),
  );
};
