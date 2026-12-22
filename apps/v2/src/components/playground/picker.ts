import { Array as Arr } from "effect";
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
  return Object.entries(
    Arr.groupBy(snapshots, (snapshot) => {
      const prefix = snapshot.id.split("/")[0] ?? snapshot.id;
      const day = /^day-0*(\d+)$/.exec(prefix)?.[1];
      return day === undefined ? prefix : `Day ${day}`;
    }),
  ).map(([day, items]) => ({ day, snapshots: items }));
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
