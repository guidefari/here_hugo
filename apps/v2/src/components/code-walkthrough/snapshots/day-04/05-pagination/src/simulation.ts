import { Effect, Option } from "effect";

export const fetchPage = Effect.fn("fetchPage")(function* (
  cursor: number,
  emit: (line: string) => void,
): Effect.fn.Return<
  readonly [ReadonlyArray<{ id: number }>, Option.Option<number>]
> {
  emit(`fetch page ${cursor}`);
  yield* Effect.sleep("500 millis");
  const products = Array.from({ length: 3 }, (_, index) => ({
    id: (cursor - 1) * 3 + index + 1,
  }));
  return [products, cursor < 4 ? Option.some(cursor + 1) : Option.none()];
});
