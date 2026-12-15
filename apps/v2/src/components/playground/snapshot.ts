export interface Snapshot {
  readonly id: string;
  readonly published?: boolean;
  readonly title: string;
  readonly entry: string;
  readonly files: Readonly<Record<string, string>>;
}

export interface SnapshotSummary {
  readonly id: string;
  readonly title: string;
}

const snapshotIdPattern = /^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*$/;

export function isSnapshotId(value: string): boolean {
  return snapshotIdPattern.test(value);
}

export function snapshotUrl(id: string): string {
  return `/play/snapshots/${id}.json`;
}

export const snapshotIndexUrl = "/play/snapshots/index.json";

export function playgroundUrl(id: string): string {
  return `/play/?snapshot=${id}`;
}

function isRecord(value: unknown): value is object {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSafeFilePath(path: string): boolean {
  return (
    path.length > 0 &&
    !path.startsWith("/") &&
    path.split("/").every((part) => part !== "" && part !== "." && part !== "..")
  );
}

function parseFiles(value: unknown): Record<string, string> | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const files: Record<string, string> = {};
  for (const [path, contents] of Object.entries(value)) {
    if (typeof contents !== "string" || !isSafeFilePath(path)) {
      return undefined;
    }
    files[path] = contents;
  }
  return Object.keys(files).length > 0 ? files : undefined;
}

export function parseSnapshot(value: unknown): Snapshot | undefined {
  if (
    !isRecord(value) ||
    !("id" in value) ||
    !("title" in value) ||
    !("entry" in value) ||
    !("files" in value)
  ) {
    return undefined;
  }
  const { id, title, entry } = value;
  const files = parseFiles(value.files);
  if (typeof id !== "string" || !isSnapshotId(id)) {
    return undefined;
  }
  if (typeof title !== "string" || typeof entry !== "string" || !files) {
    return undefined;
  }
  const snapshot = { id, title, entry, files };
  return "published" in value && value.published === false
    ? { ...snapshot, published: false }
    : snapshot;
}

export function parseSnapshotIndex(value: unknown): ReadonlyArray<SnapshotSummary> {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item): Array<SnapshotSummary> => {
    if (!isRecord(item) || !("id" in item) || !("title" in item)) {
      return [];
    }
    const { id, title } = item;
    return typeof id === "string" && isSnapshotId(id) && typeof title === "string"
      ? [{ id, title }]
      : [];
  });
}

export function orderedPaths(snapshot: Snapshot): ReadonlyArray<string> {
  const rest = Object.keys(snapshot.files)
    .filter((path) => path !== snapshot.entry && path !== "package.json")
    .sort();
  return [snapshot.entry, ...rest, "package.json"].filter((path) => path in snapshot.files);
}
