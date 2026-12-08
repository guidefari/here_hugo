import type { Files } from "./edits";
import type { PlaygroundEditor } from "./editor-contract";

export async function createEditor(
  parent: HTMLElement,
  files: Files,
  onChange: (path: string) => void,
  onTypeStatus: (message: string) => void,
): Promise<PlaygroundEditor> {
  const { createMonacoEditor } = await import("./monaco-editor");
  return createMonacoEditor(parent, files, onChange, onTypeStatus);
}
