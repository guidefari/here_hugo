import { Data, Effect, Stream } from "effect";

export class InvalidUtf8 extends Data.TaggedError("InvalidUtf8")<{
  readonly cause: unknown;
}> {}

export const decodeUtf8 = (bytes: Stream.Stream<Uint8Array>) =>
  Stream.suspend(() => {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    const decode = (chunk?: Uint8Array) =>
      Effect.try({
        try: () => decoder.decode(chunk, { stream: chunk !== undefined }),
        catch: (cause) => new InvalidUtf8({ cause }),
      });
    return bytes.pipe(
      Stream.mapEffect((chunk) => decode(chunk)),
      Stream.concat(Stream.fromEffect(decode())),
    );
  });
