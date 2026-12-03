import { Schema } from "effect";

export const Token = Schema.Struct({
  text: Schema.String,
  color: Schema.String,
  hover: Schema.optional(Schema.String),
});

export const Line = Schema.Struct({
  id: Schema.String,
  tokens: Schema.Array(Token),
});

export const Frame = Schema.Struct({
  title: Schema.String,
  filename: Schema.String,
  explanation: Schema.String,
  implication: Schema.String,
  points: Schema.optional(Schema.Array(Schema.String)),
  group: Schema.optional(Schema.String),
  links: Schema.optional(
    Schema.Array(
      Schema.Struct({
        text: Schema.String,
        href: Schema.String,
      }),
    ),
  ),
  references: Schema.optional(
    Schema.Array(
      Schema.Struct({
        text: Schema.String,
        key: Schema.String,
      }),
    ),
  ),
  prose: Schema.optional(
    Schema.Array(
      Schema.Struct({
        id: Schema.String,
        text: Schema.String,
      }),
    ),
  ),
  docs: Schema.Array(
    Schema.Struct({
      label: Schema.String,
      href: Schema.String,
      icon: Schema.optional(Schema.String),
      description: Schema.optional(Schema.String),
    }),
  ),
  code: Schema.String,
  lines: Schema.Array(Line),
  focus: Schema.Array(Schema.String),
});

export const Walkthrough = Schema.Struct({
  title: Schema.String,
  frames: Schema.NonEmptyArray(Frame),
});

export type Walkthrough = typeof Walkthrough.Type;
export type Frame = typeof Frame.Type;
