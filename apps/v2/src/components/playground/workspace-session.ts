import { Context, Schema } from "effect";
import type { Effect, Stream } from "effect";
import type { Files } from "./edits";
import type { SourceLocation } from "./editor-contract";

export type WorkspaceSignal =
  | { readonly _tag: "ChangedFiles"; readonly files: Files }
  | { readonly _tag: "OpenedEditor"; readonly location: SourceLocation }
  | { readonly _tag: "MovedCursor"; readonly location: SourceLocation };

export type TabSignal =
  | { readonly _tag: "Navigated"; readonly path: string }
  | { readonly _tag: "ChangedFiles"; readonly files: Files };

export class SourceUnavailable extends Schema.TaggedError<SourceUnavailable>()(
  "SourceUnavailable",
  {
    message: Schema.String,
  },
) {}

export class WorkspaceSession extends Context.Service<
  WorkspaceSession,
  {
    readonly open: (location: SourceLocation) => Effect.Effect<SourceLocation, SourceUnavailable>;
    readonly openFile: (path: string) => Effect.Effect<void>;
    readonly focusSearch: Effect.Effect<void>;
    readonly focusFiles: Effect.Effect<void>;
    readonly focusEditor: Effect.Effect<void>;
    readonly signals: Stream.Stream<WorkspaceSignal>;
    readonly tabSignals: Stream.Stream<TabSignal>;
  }
>()("playground/WorkspaceSession") {}
