import { join } from "node:path";
import { API } from "typescript/unstable/async";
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

export const retryable = (cause: unknown): boolean =>
  cause instanceof NetworkError ||
  (cause instanceof HttpError && [502, 503, 504].includes(cause.status))
`;

const PRELUDE = 'import { HttpError, NetworkError, retryable } from "./shared"\n';

const COMPILER_OPTIONS = {
  strict: true,
  target: "ES2022",
  module: "ESNext",
  moduleResolution: "Bundler",
  lib: ["ES2022", "DOM"],
  types: [],
  noEmit: true,
  skipLibCheck: true,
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
}

interface Target {
  readonly offset: number;
  readonly text: string;
  readonly identifier: Node;
  readonly call: Node | undefined;
}

function collectTargets(root: Node, symbols: ReadonlySet<string>, preludeLength: number) {
  const targets: Array<Target> = [];
  const visit = (node: Node, parent: Node | undefined, grandparent: Node | undefined) => {
    if (
      isIdentifier(node) &&
      symbols.has(node.text) &&
      node.end - node.text.length >= preludeLength
    ) {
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
        offset: node.end - node.text.length - preludeLength,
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

export async function computeHovers(
  requests: ReadonlyArray<HoverRequest>,
  root = join(process.cwd(), ".walkthrough-types"),
): Promise<ReadonlyArray<ReadonlyArray<Hover>>> {
  const frameFile = (index: number) => join(root, `frame-${index}.ts`);
  const files = new Map<string, string>([[join(root, "shared.ts"), SHARED_SOURCE]]);
  const prelude = (code: string) => (code === SHARED_SOURCE.trimEnd() ? "" : PRELUDE);
  requests.forEach((request, index) =>
    files.set(frameFile(index), prelude(request.code) + request.code),
  );
  const tsconfig = join(root, "tsconfig.json");
  files.set(
    tsconfig,
    JSON.stringify({ compilerOptions: COMPILER_OPTIONS, files: [...files.keys()] }),
  );

  const api = new API({
    cwd: process.cwd(),
    fs: {
      readFile: (name) => files.get(name),
      fileExists: (name) => (files.has(name) ? true : undefined),
      directoryExists: (name) => (name === root ? true : undefined),
      getAccessibleEntries: (name) =>
        name === root
          ? { files: [...files.keys()].map((file) => file.slice(root.length + 1)), directories: [] }
          : undefined,
    },
  });
  try {
    const snapshot = await api.updateSnapshot({ openProjects: [tsconfig] });
    const project = snapshot.getProject(tsconfig);
    if (!project) {
      throw new Error("TypeScript did not open the walkthrough type project");
    }
    const { checker, program } = project;
    const sources = [...files.keys()].filter((file) => file.endsWith(".ts"));
    const diagnostics = (
      await Promise.all(
        sources.flatMap((file) => [
          program.getSyntacticDiagnostics(file),
          program.getSemanticDiagnostics(file),
        ]),
      )
    ).flat();
    if (diagnostics.length > 0) {
      throw new Error(
        `Walkthrough snippets do not type-check:\n${diagnostics
          .map((diagnostic) => `${diagnostic.fileName ?? ""}: ${diagnostic.text}`)
          .join("\n")}`,
      );
    }

    const hovers: Array<ReadonlyArray<Hover>> = [];
    for (const [index, request] of requests.entries()) {
      const source = await program.getSourceFile(frameFile(index));
      if (!source) {
        throw new Error(`TypeScript did not load frame ${index + 1}`);
      }
      const frame: Array<Hover> = [];
      for (const target of collectTargets(
        source,
        new Set(request.symbols),
        prelude(request.code).length,
      )) {
        const signature = target.call ? await checker.getResolvedSignature(target.call) : undefined;
        const type = signature
          ? await checker.getReturnTypeOfSignature(signature)
          : await checker.getTypeAtLocation(target.identifier);
        if (!type || type.isErrorType()) {
          throw new Error(`No type for ${target.text} in frame ${index + 1}`);
        }
        const text = await checker.typeToString(type);
        const { line, column } = toLineColumn(request.code, target.offset);
        frame.push({
          line,
          start: column,
          end: column + target.text.length,
          type: signature ? `${target.text}(…): ${text}` : `${target.text}: ${text}`,
        });
      }
      hovers.push(frame);
    }
    return hovers;
  } finally {
    await api.close();
  }
}
