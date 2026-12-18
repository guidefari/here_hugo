import { Schema } from "effect";

export const ReplyEvent = Schema.Union([
  Schema.Struct({ type: Schema.Literal("delta"), text: Schema.String }),
  Schema.Struct({ type: Schema.Literal("completed") }),
  Schema.Struct({ type: Schema.Literal("failed"), message: Schema.String }),
]);
export type ReplyEvent = typeof ReplyEvent.Type;

export class ReplyFailed extends Schema.TaggedError<
  ReplyFailed,
  { readonly brand: unique symbol }
>()("ReplyFailed", {
  message: Schema.String,
}) {}
