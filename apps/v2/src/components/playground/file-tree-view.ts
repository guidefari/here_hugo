import { FileTree } from "@pierre/trees";
import type { FileTreeSortEntry, GitStatusEntry } from "@pierre/trees";

export interface FileTreeView {
  select(path: string): void;
  markModified(paths: ReadonlyArray<string>): void;
  collapseAll(): void;
  expandAll(): void;
  toggleFolders(): void;
  destroy(): void;
}

export function modifiedStatus(paths: ReadonlyArray<string>): ReadonlyArray<GitStatusEntry> {
  return paths.map((path) => ({ path, status: "modified" }));
}

export function byPathOrder(
  paths: ReadonlyArray<string>,
): (left: FileTreeSortEntry, right: FileTreeSortEntry) => number {
  const rank = (entry: FileTreeSortEntry) => {
    const index = paths.findIndex((path) =>
      entry.isDirectory
        ? path.startsWith(`${entry.path.replace(/\/$/, "")}/`)
        : path === entry.path,
    );
    return index === -1 ? paths.length : index;
  };
  return (left, right) => rank(left) - rank(right) || left.path.localeCompare(right.path);
}

export function renderFileTree(
  container: HTMLElement,
  paths: ReadonlyArray<string>,
  onSelect: (path: string) => void,
  onExpansionChange?: (expanded: boolean) => void,
): FileTreeView {
  const files = new Set(paths);
  const tree = new FileTree({
    paths,
    sort: byPathOrder(paths),
    flattenEmptyDirectories: false,
    initialExpansion: "open",
    initialSelectedPaths: paths.slice(0, 1),
    density: "default",
    search: true,
    icons: { set: "standard", colored: true },
    labels: { gitStatusTitles: { modified: "Edited" } },
    onSelectionChange(selected) {
      const path = selected.at(-1);
      if (path !== undefined && files.has(path)) {
        onSelect(path);
      }
    },
  });
  tree.render({ containerWrapper: container });
  const resize = () =>
    container.style.setProperty(
      "--play-tree-height",
      `${tree.getItemHeight() * tree.getVisibleCount() + 8}px`,
    );
  const directories = [
    ...new Set(
      paths.flatMap((path) => {
        const parts = path.split("/");
        return parts.slice(0, -1).map((_, index) => parts.slice(0, index + 1).join("/"));
      }),
    ),
  ];
  const hasExpanded = () => directories.some((directory) => {
    const item = tree.getItem(directory);
    return item !== null && "isExpanded" in item && item.isExpanded();
  });
  const synchronize = () => {
    resize();
    onExpansionChange?.(hasExpanded());
  };
  const unsubscribe = tree.subscribe(synchronize);
  synchronize();
  function setExpanded(expanded: boolean) {
    for (const directory of directories) {
      const item = tree.getItem(directory);
      if (item && "expand" in item && "collapse" in item) {
        if (expanded) item.expand();
        else item.collapse();
      }
    }
  }

  return {
    select(path) {
      for (const directory of directories) {
        if (path.startsWith(`${directory}/`)) {
          const item = tree.getItem(directory);
          if (item && "expand" in item) item.expand();
        }
      }
      tree.getItem(path)?.select();
    },
    markModified(modified) {
      tree.setGitStatus(modifiedStatus(modified));
    },
    collapseAll() {
      setExpanded(false);
    },
    expandAll() {
      setExpanded(true);
    },
    toggleFolders() {
      setExpanded(!hasExpanded());
    },
    destroy() {
      unsubscribe();
      tree.cleanUp();
    },
  };
}
