import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { EditorState } from "@codemirror/state";
import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { basicSetup } from "codemirror";
import type { Files } from "./edits";
import { editorTheme } from "./editor-theme";

export interface PlaygroundEditor {
  open(path: string): void;
  contents(): Files;
  replaceAll(files: Files): void;
}

function languageFor(path: string): Extension {
  if (path.endsWith(".json")) return json();
  return javascript({
    typescript: /\.(c|m)?tsx?$/.test(path),
    jsx: /\.(j|t)sx$/.test(path),
  });
}

export function createEditor(
  parent: HTMLElement,
  files: Files,
  onChange: () => void,
): PlaygroundEditor {
  const states = new Map<string, EditorState>();
  let activePath: string | undefined;

  const view = new EditorView({ parent });

  function createState(path: string, doc: string): EditorState {
    return EditorState.create({
      doc,
      extensions: [
        basicSetup,
        languageFor(path),
        editorTheme,
        EditorView.contentAttributes.of({ "aria-label": `Edit ${path}` }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChange();
        }),
      ],
    });
  }

  function replaceAll(next: Files): void {
    states.clear();
    for (const [path, contents] of Object.entries(next)) {
      states.set(path, createState(path, contents));
    }
    if (activePath) show(activePath);
  }

  function show(path: string): void {
    const state = states.get(path);
    if (!state) return;
    activePath = path;
    view.setState(state);
  }

  function open(path: string): void {
    if (activePath) states.set(activePath, view.state);
    show(path);
  }

  function contents(): Files {
    if (activePath) states.set(activePath, view.state);
    return Object.fromEntries([...states].map(([path, state]) => [path, state.doc.toString()]));
  }

  replaceAll(files);
  return { open, contents, replaceAll };
}
