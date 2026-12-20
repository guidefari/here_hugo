import { basename, dirname, join } from "node:path";
import { Effect, Schema } from "effect";
import { API, SymbolFlags } from "typescript/unstable/async";
import type { Node } from "typescript/unstable/ast";
import {
  isCallExpression,
  isIdentifier,
  isPropertyAccessExpression,
} from "typescript/unstable/ast/is";

export const SHARED_SOURCE = `export class NetworkError extends Error {}

export class HttpError extends Error {
  constructor(readonly status: number) {
    super(\`HTTP \${status}\`)
  }
}

/**
 * Returns true for NetworkError or HttpError with status 502, 503, or 504.
 * Returns false for all other causes.
 */
export const retryable = (cause: unknown): boolean =>
  cause instanceof NetworkError ||
  (cause instanceof HttpError && [502, 503, 504].includes(cause.status))
`;

const COMPILER_OPTIONS = {
  strict: true,
  target: "ES2022",
  module: "ESNext",
  moduleResolution: "Bundler",
  moduleDetection: "force",
  lib: ["ES2022", "DOM"],
  types: [],
  noEmit: true,
  skipLibCheck: true,
  allowImportingTsExtensions: true,
};

export interface Hover {
  readonly line: number;
  readonly start: number;
  readonly end: number;
  readonly type: string;
}

export interface HoverRequest {
  readonly code: string;
  readonly symbols: ReadonlyArray<string>;
  readonly source?: {
    readonly filename: string;
    readonly files: Readonly<Record<string, string>>;
  };
}

interface Target {
  readonly offset: number;
  readonly text: string;
  readonly identifier: Node;
  readonly call: Node | undefined;
}

function collectTargets(root: Node, symbols: ReadonlySet<string>) {
  const targets: Array<Target> = [];
  const visit = (node: Node, parent: Node | undefined, grandparent: Node | undefined) => {
    if (isIdentifier(node) && symbols.has(node.text)) {
      const calledDirectly = parent && isCallExpression(parent) && parent.expression === node;
      const calledAsMember =
        parent &&
        isPropertyAccessExpression(parent) &&
        parent.name === node &&
        grandparent &&
        isCallExpression(grandparent) &&
        grandparent.expression === parent;
      let call: Node | undefined;
      if (calledDirectly) {
        call = parent;
      } else if (calledAsMember) {
        call = grandparent;
      }
      targets.push({
        offset: node.end - node.text.length,
        text: node.text,
        identifier: node,
        call,
      });
    }
    node.forEachChild((child) => visit(child, node, parent));
  };
  visit(root, undefined, undefined);
  return targets.sort((a, b) => a.offset - b.offset);
}

function toLineColumn(code: string, offset: number) {
  const before = code.slice(0, offset);
  const line = before.split("\n").length - 1;
  return { line, column: offset - (before.lastIndexOf("\n") + 1) };
}

export class CompilerFailure extends Schema.TaggedError<CompilerFailure>()("CompilerFailure", {
  message: Schema.String,
  operation: Schema.String,
  cause: Schema.optional(Schema.Unknown),
}) {}

const compilerCall = <A>(operation: string, run: () => PromiseLike<A>) =>
  Effect.tryPromise({
    try: run,
    catch: (cause) =>
      new CompilerFailure({ message: `TypeScript failed during ${operation}`, operation, cause }),
  });

export const computeHovers = Effect.fn("Walkthrough.computeHovers")(function* (
  requests: ReadonlyArray<HoverRequest>,
  root: string = join(process.cwd(), ".walkthrough-types"),
  shared: ReadonlyMap<string, string> = new Map(),
): Effect.fn.Return<ReadonlyArray<ReadonlyArray<Hover>>, CompilerFailure> {
  const frameRoot = (index: number) => join(root, "frames", `frame-${index}`);
  const frameFile = (index: number) => {
    const source = requests[index]?.source;
    return source
      ? join(frameRoot(index), source.filename)
      : join(root, "frames", `frame-${index}.ts`);
  };
  const files = new Map<string, string>([
    [join(root, "shared", "errors.ts"), SHARED_SOURCE],
    ...[...shared].map(([name, source]): [string, string] => [join(root, "shared", name), source]),
  ]);
  requests.forEach((request, index) => {
    for (const [path, code] of Object.entries(request.source?.files ?? {})) {
      if (path.endsWith(".ts")) {
        files.set(join(frameRoot(index), path), code);
      }
    }
    files.set(frameFile(index), request.code);
  });
  const tsconfig = join(root, "tsconfig.json");
  const compilerOptions = [...files.values()].some((source) => /from ["']node:/.test(source))
    ? { ...COMPILER_OPTIONS, types: ["node"] }
    : COMPILER_OPTIONS;
  files.set(tsconfig, JSON.stringify({ compilerOptions, files: [...files.keys()] }));
  const directories = new Map<string, { files: Array<string>; directories: Array<string> }>();
  for (const file of files.keys()) {
    let path = file;
    while (path !== root && path.startsWith(`${root}/`)) {
      const parent = dirname(path);
      const entries = directories.get(parent) ?? { files: [], directories: [] };
      const names = path === file ? entries.files : entries.directories;
      if (!names.includes(basename(path))) {
        names.push(basename(path));
      }
      directories.set(parent, entries);
      path = parent;
    }
  }

  const acquire = Effect.try({
    try: () =>
      new API({
        cwd: process.cwd(),
        fs: {
          readFile: (name) => files.get(name),
          fileExists: (name) => (files.has(name) ? true : undefined),
          directoryExists: (name) => (directories.has(name) ? true : undefined),
          getAccessibleEntries: (name) => directories.get(name),
        },
      }),
    catch: (cause) =>
      new CompilerFailure({
        message: "TypeScript compiler could not start",
        operation: "start",
        cause,
      }),
  });
  return yield* Effect.acquireUseRelease(
    acquire,
    (api) =>
      Effect.gen(function* () {
        const snapshot = yield* compilerCall("update snapshot", () =>
          api.updateSnapshot({ openProjects: [tsconfig] }),
        );
        const project = snapshot.getProject(tsconfig);
        if (!project) {
          return yield* new CompilerFailure({
            message: "TypeScript did not open the walkthrough type project",
            operation: "open project",
          });
        }
        const { checker, program } = project;
        const sources = [...files.keys()].filter((file) => file.endsWith(".ts"));
        const diagnostics = (yield* Effect.all(
          sources.flatMap((file) => [
            compilerCall("syntactic diagnostics", () => program.getSyntacticDiagnostics(file)),
            compilerCall("semantic diagnostics", () => program.getSemanticDiagnostics(file)),
          ]),
          { concurrency: "unbounded" },
        )).flat();
        if (diagnostics.length > 0) {
          return yield* new CompilerFailure({
            message: `Walkthrough snippets do not type-check:\n${diagnostics
              .map((diagnostic) => `${diagnostic.fileName ?? ""}: ${diagnostic.text}`)
              .join("\n")}`,
            operation: "validate snippets",
          });
        }

        const hovers: Array<ReadonlyArray<Hover>> = [];
        for (const [index, request] of requests.entries()) {
          const source = yield* compilerCall("load source", () =>
            program.getSourceFile(frameFile(index)),
          );
          if (!source) {
            return yield* new CompilerFailure({
              message: `TypeScript did not load frame ${index + 1}`,
              operation: "load source",
            });
          }
          const frame: Array<Hover> = [];
          for (const target of collectTargets(source, new Set(request.symbols))) {
            const symbol = yield* compilerCall("resolve symbol", () =>
              checker.getSymbolAtLocation(target.identifier),
            );
            const declarationSymbol =
              symbol && symbol.flags & SymbolFlags.Alias
                ? yield* compilerCall("resolve alias", () => checker.getAliasedSymbol(symbol))
                : symbol;
            const call = target.call;
            const signature = call
              ? yield* compilerCall("resolve signature", () => checker.getResolvedSignature(call))
              : undefined;
            const type = yield* Effect.gen(function* () {
              if (signature) {
                return yield* compilerCall("return type", () =>
                  checker.getReturnTypeOfSignature(signature),
                );
              }
              if (
                declarationSymbol &&
                declarationSymbol.flags &
                  (SymbolFlags.TypeAlias | SymbolFlags.Interface | SymbolFlags.TypeParameter)
              ) {
                return yield* compilerCall("declared type", () =>
                  checker.getDeclaredTypeOfSymbol(declarationSymbol),
                );
              }
              const identifierType = yield* compilerCall("identifier type", () =>
                checker.getTypeAtLocation(target.identifier),
              );
              if (
                (!identifierType || identifierType.isErrorType()) &&
                declarationSymbol &&
                declarationSymbol.flags & SymbolFlags.Class
              ) {
                return yield* compilerCall("declared class type", () =>
                  checker.getDeclaredTypeOfSymbol(declarationSymbol),
                );
              }
              return identifierType;
            });
            if (!type || type.isErrorType()) {
              return yield* new CompilerFailure({
                message: `No type for ${target.text} in frame ${index + 1}`,
                operation: "resolve type",
              });
            }
            const text = yield* compilerCall("format type", () => checker.typeToString(type));
            const documentation = declarationSymbol?.declarations.some(
              (declaration) =>
                files.has(declaration.path) ||
                ((declarationSymbol.flags & SymbolFlags.Interface) !== 0 &&
                  declaration.path.endsWith("/lib.dom.d.ts")),
            )
              ? yield* compilerCall("symbol documentation", () =>
                  checker.getDocumentationCommentOfSymbol(declarationSymbol),
                )
              : "";
            const typeText = signature ? `${target.text}(…): ${text}` : `${target.text}: ${text}`;
            const { line, column } = toLineColumn(request.code, target.offset);
            frame.push({
              line,
              start: column,
              end: column + target.text.length,
              type: documentation ? `${typeText}\n\n${documentation}` : typeText,
            });
          }
          hovers.push(frame);
        }
        return hovers;
      }),
    (api) => compilerCall("close", () => api.close()),
  );
});
