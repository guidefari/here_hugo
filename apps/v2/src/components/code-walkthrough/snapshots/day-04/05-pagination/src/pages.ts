import { Context, type Effect, type Option, Stream } from "effect";

type Product = { readonly id: number };
type Page = readonly [
  products: ReadonlyArray<Product>,
  next: Option.Option<number>,
];

export const Products = Context.Service<{
  readonly fetchPage: (cursor: number) => Effect.Effect<Page>;
}>("catalog/Products");

export const firstFive = Stream.service(Products).pipe(
  Stream.flatMap(({ fetchPage }) => Stream.paginate(1, fetchPage)),
  Stream.take(5),
);
