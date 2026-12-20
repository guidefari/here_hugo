import { Schema } from "effect";

export class Unavailable extends Schema.TaggedError<Unavailable>()(
  "Unavailable",
  { message: Schema.String },
) {}

export class ReplyFailed extends Schema.TaggedError<ReplyFailed>()(
  "ReplyFailed",
  { message: Schema.String },
) {}
