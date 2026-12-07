import { create } from "./dom";
import { parseSnapshotIndex, playgroundUrl, snapshotIndexUrl } from "./snapshot";
import type { SnapshotSummary } from "./snapshot";

async function fetchIndex(): Promise<ReadonlyArray<SnapshotSummary>> {
  try {
    const response = await fetch(snapshotIndexUrl);
    if (!response.ok) {
      return [];
    }
    return parseSnapshotIndex(await response.json());
  } catch {
    return [];
  }
}

export function groupByDay(
  snapshots: ReadonlyArray<SnapshotSummary>,
): ReadonlyArray<{ readonly day: string; readonly snapshots: ReadonlyArray<SnapshotSummary> }> {
  const groups = new Map<string, Array<SnapshotSummary>>();
  for (const snapshot of snapshots) {
    const prefix = snapshot.id.split("/")[0] ?? snapshot.id;
    const day = /^day-0*(\d+)$/.exec(prefix)?.[1];
    const label = day === undefined ? prefix : `Day ${day}`;
    groups.set(label, [...(groups.get(label) ?? []), snapshot]);
  }
  return [...groups].map(([day, items]) => ({ day, snapshots: items }));
}

function title(snapshot: SnapshotSummary): string {
  const text = snapshot.title.replace(/^Day \d+: /, "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export async function renderPicker(list: HTMLElement, empty: HTMLElement): Promise<void> {
  const snapshots = await fetchIndex();
  if (snapshots.length === 0) {
    list.hidden = true;
    empty.hidden = false;
    return;
  }
  list.replaceChildren(
    ...groupByDay(snapshots).flatMap(({ day, snapshots: items }) => [
      create("h3", { class: "playground-snapshot-day" }, [day]),
      create(
        "ol",
        { class: "playground-snapshots" },
        items.map((snapshot) =>
          create("li", {}, [
            create("a", { href: playgroundUrl(snapshot.id) }, [
              create("span", {}, [title(snapshot)]),
              create("code", {}, [snapshot.id.split("/")[1] ?? snapshot.id]),
            ]),
          ]),
        ),
      ),
    ]),
  );
  list.hidden = false;
  empty.hidden = true;
}
