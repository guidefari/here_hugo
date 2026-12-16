import { Effect, Stream } from "effect";
import { fetchPage } from "./simulation.ts";

export const firstFive = (emit: (line: string) => void) =>
  Stream.paginate(1, (cursor) => fetchPage(cursor, emit)).pipe(
    Stream.take(5),
    Stream.runForEach((product) =>
      Effect.sync(() => emit(`product ${product.id}`)),
    ),
  );
