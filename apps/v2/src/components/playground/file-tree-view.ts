import { FileTree } from "@pierre/trees";
import type { FileTreeDirectoryHandle, FileTreeSortEntry, GitStatusEntry } from "@pierre/trees";
import { Array, Effect, Match, Option } from "effect";
import { parentDirectories } from "./file-tree";
import { recordPlaygroundAction } from "./telemetry";

export interface FileTreeView {
  readonly hasFolders: boolean;
  select(path: string): void;
  openFileSearch(): void;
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
    const index = Match.value(entry).pipe(
      Match.when({ isDirectory: true }, ({ path }) =>
        paths.findIndex((file) => file.startsWith(`${path.replace(/\/$/, "")}/`)),
      ),
      Match.orElse(({ path }) => paths.indexOf(path)),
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
  let synchronizing = false;
  const tree = new FileTree({
    paths,
    sort: byPathOrder(paths),
    flattenEmptyDirectories: false,
    initialExpansion: "open",
    initialSelectedPaths: paths.slice(0, 1),
    density: "default",
    search: true,
    fileTreeSearchMode: "hide-non-matches",
    searchBlurBehavior: "close",
    icons: { set: "standard", colored: true },
    labels: { searchPlaceholder: "Go to file", gitStatusTitles: { modified: "Edited" } },
    onSelectionChange(selected) {
      if (synchronizing) {
        return;
      }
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
  const directories = Array.getSomes(
    Array.dedupe(paths.flatMap(parentDirectories)).map((path) =>
      Option.fromNullOr(tree.getItem(path)).pipe(
        Option.filter((item): item is FileTreeDirectoryHandle => item.isDirectory()),
      ),
    ),
  );
  const hasExpanded = () => directories.some((directory) => directory.isExpanded());
  const synchronize = () => {
    resize();
    onExpansionChange?.(hasExpanded());
  };
  const unsubscribe = tree.subscribe(synchronize);
  synchronize();
  const setExpanded = (expanded: boolean) =>
    Match.value(expanded).pipe(
      Match.when(true, () => directories.forEach((directory) => directory.expand())),
      Match.orElse(() => directories.forEach((directory) => directory.collapse())),
    );

  const select = (path: string) =>
    Effect.sync(() => {
      synchronizing = true;
      Array.getSomes(
        tree
          .getSelectedPaths()
          .filter((selected) => selected !== path)
          .map((selected) => Option.fromNullOr(tree.getItem(selected))),
      ).forEach((item) => item.deselect());
      Option.fromNullOr(tree.getItem(path)).pipe(
        Option.filter(() => files.has(path)),
        Option.match({
          onNone: () => {},
          onSome: (file) => {
            const ancestors = new Set(parentDirectories(path));
            directories
              .filter((directory) => ancestors.has(directory.getPath().replace(/\/$/, "")))
              .forEach((directory) => directory.expand());
            file.select();
          },
        }),
      );
    }).pipe(
      Effect.ensuring(
        Effect.sync(() => {
          synchronizing = false;
        }),
      ),
    );

  return {
    hasFolders: directories.length > 0,
    select(path) {
      Effect.runSync(select(path));
    },
    openFileSearch() {
      tree.openSearch();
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
      if (directories.length === 0) {
        return;
      }
      const expand = !hasExpanded();
      setExpanded(expand);
      recordPlaygroundAction(expand ? "folders.expand" : "folders.collapse");
    },
    destroy() {
      unsubscribe();
      tree.cleanUp();
    },
  };
}
