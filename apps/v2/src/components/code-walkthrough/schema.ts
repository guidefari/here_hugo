import { Schema } from "effect";
import { RunExpectation } from "./run-state";
import { PoolRun } from "./pool-state";

export const Token = Schema.Struct({
  text: Schema.String,
  light: Schema.String,
  dark: Schema.String,
  hover: Schema.optional(Schema.String),
});

export const Line = Schema.Struct({
  id: Schema.String,
  tokens: Schema.Array(Token),
});

export const LiveRun = Schema.Struct({
  example: Schema.Literals(["original", "fetch-only", "typescript", "effect"]),
  leave: Schema.Literals(["request", "wait"]),
  blocks: Schema.Struct({
    request: Schema.Array(Schema.String),
    response: Schema.optional(Schema.Array(Schema.String)),
    rejected: Schema.optional(Schema.Array(Schema.String)),
    failed: Schema.optional(Schema.Array(Schema.String)),
    wait: Schema.Array(Schema.String),
    cancelled: Schema.Array(Schema.String),
    completed: Schema.Array(Schema.String),
  }),
  expect: RunExpectation,
});
export type LiveRun = typeof LiveRun.Type;

const Links = Schema.Array(
  Schema.Struct({
    text: Schema.String,
    href: Schema.String,
  }),
);

const References = Schema.Array(
  Schema.Struct({
    text: Schema.String,
    key: Schema.String,
    note: Schema.optional(Schema.String),
    lines: Schema.optional(Schema.Array(Schema.String)),
  }),
);

export const FrameVariant = Schema.Struct({
  primaryLabel: Schema.String,
  label: Schema.String,
  title: Schema.optional(Schema.String),
  filename: Schema.String,
  code: Schema.String,
  lines: Schema.Array(Line),
  focus: Schema.Array(Schema.String),
  snapshot: Schema.optional(Schema.String),
  pool: Schema.optional(PoolRun),
  explanation: Schema.optional(Schema.String),
  implication: Schema.optional(Schema.String),
  links: Schema.optional(Links),
  references: Schema.optional(References),
});
export type FrameVariant = typeof FrameVariant.Type;

export const Frame = Schema.Struct({
  title: Schema.String,
  technology: Schema.optional(Schema.Literals(["typescript", "effect"])),
  filename: Schema.String,
  explanation: Schema.String,
  implication: Schema.String,
  points: Schema.optional(Schema.Array(Schema.String)),
  group: Schema.optional(Schema.String),
  section: Schema.optional(Schema.String),
  links: Schema.optional(Links),
  references: Schema.optional(References),
  prose: Schema.optional(
    Schema.Array(
      Schema.Struct({
        id: Schema.String,
        text: Schema.String,
      }),
    ),
  ),
  figure: Schema.optional(
    Schema.Struct({
      src: Schema.String,
      alt: Schema.String,
      width: Schema.Number,
      height: Schema.Number,
      caption: Schema.optional(Schema.String),
    }),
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
  snapshot: Schema.optional(Schema.String),
  run: Schema.optional(LiveRun),
  pool: Schema.optional(PoolRun),
  variant: Schema.optional(FrameVariant),
  trace: Schema.optional(
    Schema.Struct({
      scenario: Schema.Literals(["import", "batch", "refresh", "cleanup", "cleanup-typescript"]),
      focus: Schema.Record(Schema.String, Schema.Array(Schema.String)),
    }),
  ),
});

export const Walkthrough = Schema.Struct({
  title: Schema.String,
  frames: Schema.NonEmptyArray(Frame),
});

export type Walkthrough = typeof Walkthrough.Type;
export type Frame = typeof Frame.Type;
