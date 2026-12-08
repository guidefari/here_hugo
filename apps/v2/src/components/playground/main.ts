import { requireElement } from "./dom";
import { renderPicker } from "./picker";
import { isSnapshotId, parseSnapshot, snapshotUrl } from "./snapshot";
import type { Snapshot } from "./snapshot";
import { snapshotOrigin } from "./origin";
import { mountWorkspace } from "./workspace";

async function fetchSnapshot(id: string): Promise<Snapshot | undefined> {
  try {
    const response = await fetch(snapshotUrl(id));
    if (!response.ok) {
      return undefined;
    }
    return parseSnapshot(await response.json());
  } catch {
    return undefined;
  }
}

function showError(root: HTMLElement, message: string): void {
  const error = requireElement(root, "[data-play-error]");
  const back = document.createElement("a");
  back.href = "/play/";
  back.textContent = "See all snapshots";
  error.replaceChildren(`${message} `, back, ".");
  error.hidden = false;
}

export async function startPlayground(): Promise<void> {
  const root = document.querySelector<HTMLElement>("[data-playground]");
  if (!root) {
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const id = params.get("snapshot");
  const shortcut = root.querySelector("[data-play-shortcut]");
  if (shortcut && /Mac|iPhone|iPad/.test(navigator.platform)) {
    shortcut.textContent = "⌘ ⏎";
  }
  if (!id) {
    requireElement(root, "[data-play-picker]").hidden = false;
    await renderPicker(
      requireElement(root, "[data-play-list]"),
      requireElement(root, "[data-play-empty]"),
    );
    return;
  }

  const snapshot = isSnapshotId(id) ? await fetchSnapshot(id) : undefined;
  if (!snapshot) {
    showError(root, `Couldn't load the snapshot "${id}".`);
    return;
  }

  const origin = snapshotOrigin(snapshot.id, params.get("from"));
  const back = requireElement(root, "[data-play-back]");
  back.setAttribute("href", origin.href);
  requireElement(root, "[data-play-back-label]").textContent = origin.label;
  document.title = `${snapshot.title} | Playground`;
  requireElement(root, "[data-play-subtitle]").textContent = snapshot.title;
  try {
    await mountWorkspace(root, snapshot);
  } catch (error) {
    showError(
      root,
      `Couldn't open the editor: ${error instanceof Error ? error.message : String(error)}.`,
    );
  }
}
