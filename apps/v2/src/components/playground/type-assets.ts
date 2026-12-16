import { Schema } from "effect";

export const TypeAssets = Schema.Struct({
  version: Schema.String,
  files: Schema.Record(Schema.String, Schema.String),
  parser: Schema.optional(Schema.Record(Schema.String, Schema.String)),
});

export type TypeAssets = typeof TypeAssets.Type;
