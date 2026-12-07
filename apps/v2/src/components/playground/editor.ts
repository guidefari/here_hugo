import { File } from "@pierre/diffs";
import { Editor } from "@pierre/diffs/edit";
import type { Files } from "./edits";

export interface PlaygroundEditor {
  open(path: string): void;
  contents(): Files;
  replaceAll(files: Files): void;
}

const darkScheme = "(prefers-color-scheme: dark)";

const shellCSS = `
:host {
  display: block;
  height: 100%;
  --diffs-dark-bg: var(--play-code-dark-bg);
  --diffs-light-bg: var(--play-code-light-bg);
}
pre {
  height: 100%;
}
[data-code] {
  height: 100%;
  align-content: start;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--play-scrollbar) transparent;
}
`;

function themeType(): "dark" | "light" {
  return matchMedia(darkScheme).matches ? "dark" : "light";
}

export function createEditor(
  parent: HTMLElement,
  files: Files,
  onChange: (path: string) => void,
): PlaygroundEditor {
  const documents = new Map<string, string>(Object.entries(files));
  let activePath: string | undefined;
  let generation = 0;
  let finish: (() => void) | undefined;

  const view = new File({
    theme: { dark: "pierre-dark", light: "pierre-light" },
    themeType: themeType(),
    disableFileHeader: true,
    overflow: "scroll",
    unsafeCSS: shellCSS,
    onEditChange(event) {
      if (activePath === undefined) {
        return;
      }
      documents.set(activePath, event.file.contents);
      onChange(activePath);
    },
    onEditComplete() {
      return "accept";
    },
  });

  matchMedia(darkScheme).addEventListener("change", () => view.setThemeType(themeType()));

  function show(path: string): void {
    const contents = documents.get(path);
    if (contents === undefined) {
      return;
    }
    finish?.();
    finish = undefined;
    activePath = path;
    view.render({ file: { name: path, contents }, containerWrapper: parent });
    const editor = new Editor("file", {}, `playground:${generation}:${path}`);
    finish = editor.edit(view);
    parent.scrollTo({ top: 0, left: 0 });
  }

  function open(path: string): void {
    if (path !== activePath) {
      show(path);
    }
  }

  function replaceAll(next: Files): void {
    finish?.();
    finish = undefined;
    generation += 1;
    documents.clear();
    for (const [path, contents] of Object.entries(next)) {
      documents.set(path, contents);
    }
    const path = activePath;
    activePath = undefined;
    if (path !== undefined) {
      show(path);
    }
  }

  function contents(): Files {
    return Object.fromEntries(documents);
  }

  return { open, contents, replaceAll };
}
