import { requireElement } from "./dom";
import { renderPicker } from "./picker";
import { isSnapshotId, parseSnapshot, snapshotUrl } from "./snapshot";
import type { Snapshot } from "./snapshot";
import { snapshotOrigin } from "./origin";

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
  const loading = requireElement(root, "[data-play-loading]");
  const retry = requireElement(root, "[data-play-retry]");
  const slowLoad = setTimeout(() => {
    retry.hidden = false;
  }, 10_000);
  try {
    await openPlayground(root, params);
  } catch (error) {
    requireElement(root, "[data-play-workspace]").hidden = true;
    requireElement(root, "[data-play-actions]").hidden = true;
    showError(
      root,
      `Couldn't open the playground: ${error instanceof Error ? error.message : String(error)}.`,
    );
  } finally {
    clearTimeout(slowLoad);
    loading.hidden = true;
  }
}

async function openPlayground(root: HTMLElement, params: URLSearchParams): Promise<void> {
  const stage = requireElement(root, "[data-play-loading-stage]");
  const detail = requireElement(root, "[data-play-loading-detail]");
  const id = params.get("snapshot");
  const shortcut = root.querySelector("[data-play-shortcut]");
  if (shortcut && /Mac|iPhone|iPad/.test(navigator.platform)) {
    shortcut.textContent = "⌘ ⏎";
  }
  if (!id) {
    stage.textContent = "Loading examples…";
    detail.textContent = "Finding runnable snapshots from the walkthroughs.";
    await renderPicker(
      requireElement(root, "[data-play-list]"),
      requireElement(root, "[data-play-empty]"),
    );
    requireElement(root, "[data-play-picker]").hidden = false;
    return;
  }

  stage.textContent = "Loading project files…";
  detail.textContent = "The example will run automatically in this tab.";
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
  stage.textContent = "Loading the editor…";
  detail.textContent =
    "Your files are ready. Next, Node will start and run the example in this tab.";
  const { mountWorkspace } = await import("./workspace");
  await mountWorkspace(root, snapshot);
}
