import { Schema } from "effect";

export class ReadExportError extends Schema.TaggedError<
  ReadExportError,
  { readonly brand: unique symbol }
>()("ReadExportError", { file: Schema.String, cause: Schema.Unknown }) {}
