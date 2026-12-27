import type { RecentEntry, RecentHeading, RecentRow } from "./recent-feed";

export type Session = {
  readonly type: "session";
  readonly key: string;
  readonly entries: [RecentEntry, ...Array<RecentEntry>];
};

type Block = Session | RecentHeading;

const sameRecord = (a: RecentEntry, b: RecentEntry) => {
  if (a.source !== b.source) {
    return false;
  }
  if (a.albumRef && b.albumRef) {
    return a.albumRef.id === b.albumRef.id;
  }
  return a.album !== "" && a.album === b.album && a.artist === b.artist;
};

export function sessionsOf(rows: ReadonlyArray<RecentRow>) {
  const days: Array<{ label: string; blocks: Array<Block> }> = [];
  for (const row of rows) {
    const day = days.at(-1);
    if (row.type === "heading") {
      if (row.group) {
        day?.blocks.push(row);
      } else {
        days.push({ label: row.label, blocks: [] });
      }
      continue;
    }
    const open = day?.blocks.at(-1);
    if (open?.type === "session" && sameRecord(open.entries[0], row)) {
      open.entries.push(row);
    } else {
      day?.blocks.push({ type: "session", key: row.key, entries: [row] });
    }
  }
  return days;
}
