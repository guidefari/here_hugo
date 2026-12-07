export type Files = Readonly<Record<string, string>>;

export interface EditStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function editsKey(snapshotId: string): string {
  return `playground:edits:${snapshotId}`;
}

export function browserStore(): EditStore | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function readEdits(store: EditStore | undefined, snapshotId: string): Files {
  try {
    const raw = store?.getItem(editsKey(snapshotId));
    if (!raw) {
      return {};
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return {};
    }
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    );
  } catch {
    return {};
  }
}

export function changedFiles(original: Files, current: Files): Files {
  return Object.fromEntries(
    Object.entries(current).filter(
      ([path, contents]) => path in original && original[path] !== contents,
    ),
  );
}

export function writeEdits(
  store: EditStore | undefined,
  snapshotId: string,
  original: Files,
  current: Files,
): void {
  const changed = changedFiles(original, current);
  try {
    if (Object.keys(changed).length === 0) {
      store?.removeItem(editsKey(snapshotId));
    } else {
      store?.setItem(editsKey(snapshotId), JSON.stringify(changed));
    }
  } catch {
    return;
  }
}

export function clearEdits(store: EditStore | undefined, snapshotId: string): void {
  try {
    store?.removeItem(editsKey(snapshotId));
  } catch {
    return;
  }
}

export function applyEdits(original: Files, edits: Files): Files {
  return Object.fromEntries(
    Object.entries(original).map(([path, contents]) => [path, edits[path] ?? contents]),
  );
}
