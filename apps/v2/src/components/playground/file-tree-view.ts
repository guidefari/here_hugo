import { FileTree } from "@pierre/trees";
import type { FileTreeSortEntry, GitStatusEntry } from "@pierre/trees";

export interface FileTreeView {
  select(path: string): void;
  markModified(paths: ReadonlyArray<string>): void;
}

export function modifiedStatus(paths: ReadonlyArray<string>): ReadonlyArray<GitStatusEntry> {
  return paths.map((path) => ({ path, status: "modified" }));
}

export function byPathOrder(
  paths: ReadonlyArray<string>,
): (left: FileTreeSortEntry, right: FileTreeSortEntry) => number {
  const rank = (entry: FileTreeSortEntry) => {
    const index = paths.indexOf(entry.path);
    return index === -1 ? paths.length : index;
  };
  return (left, right) => rank(left) - rank(right) || left.path.localeCompare(right.path);
}

export function renderFileTree(
  container: HTMLElement,
  paths: ReadonlyArray<string>,
  onSelect: (path: string) => void,
): FileTreeView {
  const files = new Set(paths);
  const tree = new FileTree({
    paths,
    sort: byPathOrder(paths),
    initialExpansion: "open",
    initialSelectedPaths: paths.slice(0, 1),
    density: "compact",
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
  container.style.setProperty(
    "--play-tree-height",
    `${tree.getItemHeight() * tree.getVisibleCount() + 8}px`,
  );

  return {
    select(path) {
      tree.getItem(path)?.select();
    },
    markModified(modified) {
      tree.setGitStatus(modifiedStatus(modified));
    },
  };
}
