// oxlint-disable-next-line import/no-namespace -- Shiki requires the complete Monaco module contract.
import * as monaco from "monaco-editor/editor/editor.api";
import {
  getTypeScriptWorker,
  ModuleKind,
  ModuleResolutionKind,
  ScriptTarget,
  typescriptDefaults,
} from "monaco-editor/languages/features/typescript/register";
import editorWorkerUrl from "monaco-editor/editor/editor.worker?worker&url";
import typeScriptWorkerUrl from "monaco-editor/languages/features/typescript/ts.worker?worker&url";
import "monaco-editor/languages/definitions/typescript/register";
import "monaco-editor/languages/definitions/javascript/register";
import "monaco-editor/editor/contrib/gotoSymbol/browser/goToCommands";
import "monaco-editor/editor/contrib/gotoSymbol/browser/link/goToDefinitionAtPosition";
import "monaco-editor/editor/contrib/hover/browser/hoverContribution";
import "monaco-editor/editor/contrib/find/browser/findController";
import "monaco-editor/editor/contrib/suggest/browser/suggestController";
import "monaco-editor/editor/contrib/contextmenu/browser/contextmenu";
import "monaco-editor/editor/contrib/clipboard/browser/clipboard";
import { Schema } from "effect";
import { version as effectVersion } from "effect/package.json";
import { TypeAssets } from "./type-assets";

function createWorker(source: string): Worker {
  const url = URL.createObjectURL(
    new Blob([`import ${JSON.stringify(source)};`], { type: "text/javascript" }),
  );
  try {
    return new Worker(url, { type: "module" });
  } finally {
    URL.revokeObjectURL(url);
  }
}

globalThis.MonacoEnvironment = {
  getWorker(_workerId, label) {
    const source =
      label === "typescript" || label === "javascript" ? typeScriptWorkerUrl : editorWorkerUrl;
    return createWorker(new URL(source, location.origin).href);
  },
};

typescriptDefaults.setCompilerOptions({
  target: ScriptTarget.ESNext,
  module: ModuleKind.ESNext,
  moduleResolution: ModuleResolutionKind.NodeJs,
  strict: true,
  noEmit: true,
  allowImportingTsExtensions: true,
  skipLibCheck: true,
  allowNonTsExtensions: true,
});
typescriptDefaults.setEagerModelSync(true);

export const workspaceUri = (path: string) => monaco.Uri.file(`/workspace/${path}`);
export const workspacePath = (uri: monaco.Uri) => uri.path.replace(/^\/workspace\//, "");
const declarations = new Map<string, string>();
let typesReady: Promise<void> | undefined;

export function loadEffectTypes(): Promise<void> {
  typesReady ??= (async () => {
    const response = await fetch(`/play/types/effect-${effectVersion}.json`);
    if (!response.ok) {
      throw new Error(`Type declarations returned HTTP ${response.status}`);
    }
    const assets = Schema.decodeUnknownSync(TypeAssets)(await response.json());
    if (assets.version !== effectVersion) {
      throw new Error("Effect declaration version mismatch");
    }
    for (const [path, source] of Object.entries(assets.files)) {
      const uri = workspaceUri(`node_modules/effect/${path}`);
      declarations.set(uri.toString(), source);
    }
    for (const [path, source] of Object.entries(assets.parser ?? {})) {
      const uri = workspaceUri(`node_modules/eventsource-parser/${path}`);
      declarations.set(uri.toString(), source);
    }
    typescriptDefaults.setExtraLibs(
      [...declarations].map(([filePath, content]) => ({ filePath, content })),
    );
    const worker = await getTypeScriptWorker();
    await worker(
      ...monaco.editor
        .getModels()
        .filter((model) => model.getLanguageId() === "typescript")
        .map((model) => model.uri),
    );
  })();
  return typesReady;
}

export function dependencyModel(uri: monaco.Uri): monaco.editor.ITextModel | undefined {
  const source = declarations.get(uri.toString());
  if (source === undefined) {
    return undefined;
  }
  return monaco.editor.getModel(uri) ?? monaco.editor.createModel(source, "typescript", uri);
}

export { monaco };
