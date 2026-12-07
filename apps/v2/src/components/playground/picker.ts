import { create } from "./dom";
import { parseSnapshotIndex, playgroundUrl, snapshotIndexUrl } from "./snapshot";
import type { SnapshotSummary } from "./snapshot";

async function fetchIndex(): Promise<ReadonlyArray<SnapshotSummary>> {
  try {
    const response = await fetch(snapshotIndexUrl);
    if (!response.ok) return [];
    return parseSnapshotIndex(await response.json());
  } catch {
    return [];
  }
}

export async function renderPicker(list: HTMLElement, empty: HTMLElement): Promise<void> {
  const snapshots = await fetchIndex();
  if (snapshots.length === 0) {
    list.hidden = true;
    empty.hidden = false;
    return;
  }
  list.replaceChildren(
    ...snapshots.map((snapshot) =>
      create("li", {}, [
        create("a", { href: playgroundUrl(snapshot.id) }, [snapshot.title]),
        " ",
        create("code", {}, [snapshot.id]),
      ]),
    ),
  );
  list.hidden = false;
  empty.hidden = true;
}
