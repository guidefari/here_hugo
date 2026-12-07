import { create } from "./dom";

const arrowOffsets: Readonly<Record<string, number>> = {
  ArrowDown: 1,
  ArrowRight: 1,
  ArrowUp: -1,
  ArrowLeft: -1,
};

export interface FileTabs {
  select(path: string): void;
}

export function renderFileTabs(
  container: HTMLElement,
  paths: ReadonlyArray<string>,
  onSelect: (path: string) => void,
): FileTabs {
  const buttons = new Map<string, HTMLButtonElement>();
  const list = create("div", {
    role: "tablist",
    "aria-label": "Files",
    class: "playground-file-list",
  });

  function select(path: string): void {
    for (const [buttonPath, button] of buttons) {
      const active = buttonPath === path;
      button.setAttribute("aria-selected", String(active));
      button.tabIndex = active ? 0 : -1;
    }
  }

  for (const path of paths) {
    const button = create("button", { type: "button", role: "tab", class: "playground-file" }, [
      path,
    ]);
    button.addEventListener("click", () => {
      select(path);
      onSelect(path);
    });
    button.addEventListener("keydown", (event) => {
      const offset = arrowOffsets[event.key];
      if (offset === undefined) return;
      event.preventDefault();
      const index = (paths.indexOf(path) + offset + paths.length) % paths.length;
      const next = paths[index];
      if (next === undefined) return;
      buttons.get(next)?.focus();
      select(next);
      onSelect(next);
    });
    buttons.set(path, button);
    list.append(button);
  }

  container.replaceChildren(list);
  return { select };
}
