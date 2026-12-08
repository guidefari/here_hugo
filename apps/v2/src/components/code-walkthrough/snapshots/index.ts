export interface Snapshot {
  readonly id: string;
  readonly title: string;
  readonly entry: string;
  readonly files: Readonly<Record<string, string>>;
}

const sources = import.meta.glob<string>("./*/*/**", {
  query: "?raw",
  import: "default",
  eager: true,
});

function groupSnapshotFiles(
  raw: Readonly<Record<string, string>>,
): ReadonlyMap<string, Readonly<Record<string, string>>> {
  const grouped = new Map<string, Record<string, string>>();
  for (const [path, contents] of Object.entries(raw)) {
    const [day, slug, ...rest] = path.replace(/^\.\//, "").split("/");
    if (day === undefined || slug === undefined || rest.length === 0) {
      continue;
    }
    const id = `${day}/${slug}`;
    const files = grouped.get(id) ?? {};
    files[rest.join("/")] = contents;
    grouped.set(id, files);
  }
  return grouped;
}

function describe(files: Readonly<Record<string, string>>): string | undefined {
  const manifest: unknown = JSON.parse(files["package.json"] ?? "null");
  if (
    typeof manifest !== "object" ||
    manifest === null ||
    !("description" in manifest)
  ) {
    return undefined;
  }
  return typeof manifest.description === "string"
    ? manifest.description
    : undefined;
}

export const snapshots: ReadonlyArray<Snapshot> = [
  ...groupSnapshotFiles(sources),
]
  .map(([id, files]) => ({
    id,
    title: describe(files) ?? id,
    entry: "src/index.ts" in files ? "src/index.ts" : "main.ts",
    files,
  }))
  .sort((left, right) => left.id.localeCompare(right.id));

export function findSnapshot(id: string): Snapshot | undefined {
  return snapshots.find((snapshot) => snapshot.id === id);
}
