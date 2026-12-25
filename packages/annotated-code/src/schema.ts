import { Schema } from "effect";

export const Token = Schema.Struct({
  text: Schema.String,
  light: Schema.String,
  dark: Schema.String,
  hover: Schema.optional(Schema.String),
});
export type Token = typeof Token.Type;

export const Line = Schema.Struct({
  id: Schema.String,
  tokens: Schema.Array(Token),
});
export type Line = typeof Line.Type;

export const HoverEntry = Schema.Struct({
  signature: Schema.String,
  summary: Schema.optional(Schema.String),
  mdnUrl: Schema.optional(Schema.String),
});
export type HoverEntry = typeof HoverEntry.Type;

export const ProseReference = Schema.Struct({
  text: Schema.String,
  key: Schema.String,
  note: Schema.optional(Schema.String),
  lines: Schema.optional(Schema.Array(Schema.String)),
});
export type ProseReference = typeof ProseReference.Type;
