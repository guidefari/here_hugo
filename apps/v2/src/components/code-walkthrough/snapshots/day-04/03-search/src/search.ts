import { Context, Effect, Stream } from "effect";

export const Products = Context.Service<{
  readonly search: (query: string) => Effect.Effect<string>;
}>("catalog/Products");

export const results = (queries: Stream.Stream<string>) =>
  queries.pipe(
    Stream.changes,
    Stream.switchMap((query) =>
      Products.use(({ search }) => search(query)).pipe(
        Effect.delay("300 millis"),
        Stream.fromEffect,
      ),
    ),
  );
