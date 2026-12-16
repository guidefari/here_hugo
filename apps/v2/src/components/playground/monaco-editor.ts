import type { Files } from "./edits";
import type { PlaygroundEditor, SourceLocation } from "./editor-contract";
import { currentEditorMode, editorThemeName, installEditorThemes } from "./editor-theme";
import {
  dependencyModel,
  loadEffectTypes,
  monaco,
  workspacePath,
  workspaceUri,
} from "./monaco-setup";

const changeTheme = () => monaco.editor.setTheme(editorThemeName[currentEditorMode()]);

export function createMonacoEditor(
  parent: HTMLElement,
  files: Files,
  onChange: (path: string) => void,
  onTypeStatus: (message: string) => void,
): PlaygroundEditor {
  const models = new Map<string, monaco.editor.ITextModel>();
  const views = new Map<string, monaco.editor.ICodeEditorViewState>();
  const listeners = new Set<(location: SourceLocation) => void>();
  const cursorListeners = new Set<(location: SourceLocation) => void>();
  const disposables: Array<monaco.IDisposable> = [];
  let activePath: string | undefined;
  let resetting = false;
  let destroyed = false;
  let opening = false;
  installEditorThemes(monaco);

  const editor = monaco.editor.create(parent, {
    automaticLayout: true,
    editContext: false,
    theme: editorThemeName[currentEditorMode()],
    fontFamily: '"JetBrains Mono", ui-monospace, monospace',
    fontSize: 13,
    lineHeight: 21,
    minimap: { enabled: false },
    scrollBeyondLastLine: false,
    padding: { top: 12 },
    tabSize: 2,
    ariaLabel: "Code editor",
    fixedOverflowWidgets: true,
    renderValidationDecorations: "on",
    gotoLocation: { multipleDefinitions: "goto", multipleDeclarations: "goto" },
  });

  function addModel(path: string, source: string) {
    const language = path.endsWith(".json") ? "json" : "typescript";
    const model = monaco.editor.createModel(source, language, workspaceUri(path));
    models.set(path, model);
    disposables.push(
      model.onDidChangeContent(() => {
        if (!resetting) {
          onChange(path);
        }
      }),
    );
  }
  for (const [path, source] of Object.entries(files)) {
    addModel(path, source);
  }

  function location(): SourceLocation | undefined {
    const position = editor.getPosition();
    return activePath && position
      ? { path: activePath, line: position.lineNumber, column: position.column }
      : undefined;
  }

  function open(path: string, target?: SourceLocation): boolean {
    if (path === activePath && !target) {
      return true;
    }
    const uri = workspaceUri(path);
    const model = models.get(path) ?? dependencyModel(uri);
    if (!model) {
      return false;
    }
    opening = true;
    if (activePath) {
      const state = editor.saveViewState();
      if (state) {
        views.set(activePath, state);
      }
    }
    activePath = path;
    editor.setModel(model);
    editor.updateOptions({ readOnly: !models.has(path), ariaLabel: `${path} code editor` });
    const previous = views.get(path);
    if (previous) {
      editor.restoreViewState(previous);
    }
    if (target) {
      const position = { lineNumber: target.line, column: target.column };
      editor.setPosition(position);
      editor.revealPositionInCenter(position);
      editor.focus();
    }
    const current = location();
    opening = false;
    if (current) {
      for (const listener of listeners) {
        listener(current);
      }
    }
    return true;
  }

  disposables.push(
    monaco.editor.registerEditorOpener({
      openCodeEditor(_source, uri, selection) {
        const path = workspacePath(uri);
        if (!models.has(path) && !dependencyModel(uri)) {
          return false;
        }
        let line = 1;
        let column = 1;
        if (selection) {
          if ("startLineNumber" in selection) {
            line = selection.startLineNumber;
            column = selection.startColumn;
          } else {
            line = selection.lineNumber;
            column = selection.column;
          }
        }
        open(path, { path, line, column });
        return true;
      },
    }),
  );

  const themeObserver = new MutationObserver(changeTheme);
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  disposables.push(
    editor.onDidChangeCursorPosition(() => {
      const current = location();
      if (!opening && current) {
        for (const listener of cursorListeners) {
          listener(current);
        }
      }
    }),
  );
  onTypeStatus("Loading Effect types");
  const ready = loadEffectTypes();
  void ready.then(
    () => {
      if (!destroyed) {
        onTypeStatus("TypeScript ready");
      }
    },
    () => {
      if (!destroyed) {
        onTypeStatus("Effect types unavailable. Reload to retry.");
      }
    },
  );

  return {
    ready,
    open,
    location,
    focus: () => editor.focus(),
    contents: () =>
      Object.fromEntries([...models].map(([path, model]) => [path, model.getValue()])),
    replaceAll(next) {
      resetting = true;
      for (const [path, source] of Object.entries(next)) {
        models.get(path)?.setValue(source);
      }
      resetting = false;
    },
    onNavigate(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    onCursor(listener) {
      cursorListeners.add(listener);
      return () => {
        cursorListeners.delete(listener);
      };
    },
    destroy() {
      destroyed = true;
      themeObserver.disconnect();
      for (const disposable of disposables) {
        disposable.dispose();
      }
      editor.dispose();
      for (const model of models.values()) {
        model.dispose();
      }
      listeners.clear();
      cursorListeners.clear();
    },
  };
}
