import { Schema } from "effect";
import { Route } from "effect/ui";
import type { SourceLocation } from "./editor-contract";

const PositivePosition = Schema.Int.check(
  Schema.isGreaterThanOrEqualTo(1),
  Schema.isLessThanOrEqualTo(1_000_000),
);
const FilePath = Schema.String.check(Schema.isPattern(/^(?!\/)(?!.*(?:^|\/)\.\.(?:\/|$))[^\0]+$/));

export const SourcePosition = Schema.Struct({
  path: FilePath,
  line: PositivePosition,
  column: PositivePosition,
});

export const WorkspaceRoute = Route.union({
  Workspace: Route.make("/play", {
    search: {
      snapshot: Schema.optional(Schema.String),
      from: Schema.optional(Schema.String),
      file: Schema.optional(FilePath),
      line: Schema.optional(PositivePosition),
      column: Schema.optional(PositivePosition),
      q: Schema.optional(Schema.String),
      matchCase: Schema.optional(Schema.Literals(["1"])),
      regex: Schema.optional(Schema.Literals(["1"])),
    },
  }),
});

export function routePosition(route: typeof WorkspaceRoute.Type, entry: string): SourceLocation {
  return {
    path: route.search.file ?? entry,
    line: route.search.line ?? 1,
    column: route.search.column ?? 1,
  };
}

export function samePosition(left: SourceLocation, right: SourceLocation): boolean {
  return left.path === right.path && left.line === right.line && left.column === right.column;
}
