import { Data } from "effect";

export class ReplyFailed extends Data.TaggedError("ReplyFailed")<{
  readonly message: string;
}> {}
