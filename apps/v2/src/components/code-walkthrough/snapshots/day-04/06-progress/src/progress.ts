import { Effect, Stream } from "effect";

export const showProgress = (
  completed: Stream.Stream<number>,
  emit: (line: string) => void,
) =>
  completed.pipe(
    Stream.scan(
      () => 0,
      (total, count) => total + count,
    ),
    Stream.runForEach((total) =>
      Effect.sync(() => emit(`progress ${total}/5`)),
    ),
  );
