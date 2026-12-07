import type { Snapshot } from "./index";

export function snapshotDay(id: string): number | undefined {
  const match = /^day-(\d+)\//.exec(id);
  return match?.[1] === undefined ? undefined : Number(match[1]);
}

export function listedSnapshots(
  snapshots: ReadonlyArray<Snapshot>,
  publishedDays: ReadonlySet<number>,
): ReadonlyArray<Snapshot> {
  return snapshots.filter(({ id }) => {
    const day = snapshotDay(id);
    return day !== undefined && publishedDays.has(day);
  });
}

export function seriesDays(
  entries: unknown,
  series: string,
): ReadonlySet<number> {
  const days = new Set<number>();
  if (!Array.isArray(entries)) {
    return days;
  }
  const list: ReadonlyArray<unknown> = entries;
  for (const entry of list) {
    if (typeof entry !== "object" || entry === null || !("data" in entry)) {
      continue;
    }
    const { data } = entry;
    if (typeof data !== "object" || data === null) {
      continue;
    }
    if (!("series" in data) || data.series !== series) {
      continue;
    }
    if ("series_order" in data && typeof data.series_order === "number") {
      days.add(data.series_order);
    }
  }
  return days;
}
