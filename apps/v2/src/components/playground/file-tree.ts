import type { DirectoryNode, FileSystemTree } from "@webcontainer/api";
import type { Files } from "./edits";

export function toFileSystemTree(files: Files): FileSystemTree {
  const root: FileSystemTree = {};
  for (const [path, contents] of Object.entries(files)) {
    const parts = path.split("/");
    const name = parts.pop();
    if (!name) {
      continue;
    }
    let directory = root;
    for (const part of parts) {
      const existing = directory[part];
      const node: DirectoryNode =
        existing && "directory" in existing ? existing : { directory: {} };
      directory[part] = node;
      directory = node.directory;
    }
    directory[name] = { file: { contents } };
  }
  return root;
}

export function parentDirectories(path: string): ReadonlyArray<string> {
  const parts = path.split("/").slice(0, -1);
  return parts.map((_, index) => parts.slice(0, index + 1).join("/"));
}
