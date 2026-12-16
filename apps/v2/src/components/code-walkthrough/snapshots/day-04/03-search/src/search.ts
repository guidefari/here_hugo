import { Effect, Stream } from "effect";
import { searchProducts, typedQueries } from "./simulation.ts";

export const search = (emit: (line: string) => void) =>
  typedQueries(emit).pipe(
    Stream.debounce("300 millis"),
    Stream.changes,
    Stream.switchMap((query) => Stream.fromEffect(searchProducts(query, emit))),
    Stream.runForEach((result) => Effect.sync(() => emit(`show ${result}`))),
  );
