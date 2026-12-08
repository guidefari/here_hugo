import { Schema } from "effect";

export const TypeAssets = Schema.Struct({
  version: Schema.String,
  files: Schema.Record(Schema.String, Schema.String),
});

export interface TypeAssets extends Schema.Schema.Type<typeof TypeAssets> {}
