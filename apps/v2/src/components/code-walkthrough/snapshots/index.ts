export interface Snapshot {
  readonly id: string;
  readonly title: string;
  readonly entry: string;
  readonly files: Readonly<Record<string, string>>;
}

const snapshotTitles: Readonly<Record<string, string>> = {
  "day-03/02-one-at-a-time": "Day 3: import products one at a time",
  "day-03/03-promise-all": "Day 3: start every import at once with Promise.all",
  "day-03/04-worker-pool": "Day 3: a worker pool with three workers",
  "day-03/07-pool-cancel": "Day 3: the worker pool when the user cancels",
  "day-03/08-pool-failure": "Day 3: the worker pool when product 5 fails",
  "day-03/10-effect-foreach": "Day 3: Effect.forEach with a concurrency limit",
  "day-03/11-effect-cancel": "Day 3: Effect.forEach when the user cancels",
  "day-03/12-effect-failure": "Day 3: Effect.forEach when product 5 fails",
};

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

export const snapshots: ReadonlyArray<Snapshot> = [...groupSnapshotFiles(sources)]
  .map(([id, files]) => ({ id, title: snapshotTitles[id] ?? id, entry: "main.ts", files }))
  .sort((left, right) => left.id.localeCompare(right.id));

export function findSnapshot(id: string): Snapshot | undefined {
  return snapshots.find((snapshot) => snapshot.id === id);
}
