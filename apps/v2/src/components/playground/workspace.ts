import { requireButton, requireElement } from "./dom";
import { createEditor } from "./editor";
import { applyEdits, browserStore, changedFiles, clearEdits, readEdits, writeEdits } from "./edits";
import { renderFallback, unsupportedReason } from "./fallback";
import { renderFileTree } from "./file-tree-view";
import { createRuntime } from "./runtime";
import { orderedPaths } from "./snapshot";
import type { Snapshot } from "./snapshot";
import { RunStatus, isBusy, statusLabel } from "./status";
import type { RunStatusValue } from "./status";
import { createTerminal } from "./terminal";

const saveDelayMs = 400;

export async function mountWorkspace(root: HTMLElement, snapshot: Snapshot): Promise<void> {
  const workspace = requireElement(root, "[data-play-workspace]");
  const actions = requireElement(root, "[data-play-actions]");
  const status = requireElement(root, "[data-play-status]");
  const statusText = requireElement(root, "[data-play-status-text]");
  const notice = requireElement(root, "[data-play-notice]");
  const terminalHost = requireElement(root, "[data-play-terminal]");
  const runButton = requireButton(root, "[data-play-run]");
  const resetButton = requireButton(root, "[data-play-reset]");

  const store = browserStore();
  const paths = orderedPaths(snapshot);
  const filename = requireElement(root, "[data-play-filename]");
  const saved = requireElement(root, "[data-play-saved]");
  const typeStatus = requireElement(root, "[data-play-types]");
  const editor = await createEditor(
    requireElement(root, "[data-play-editor]"),
    applyEdits(snapshot.files, readEdits(store, snapshot.id)),
    scheduleSave,
    (message) => {
      typeStatus.textContent = message;
    },
  );
  const folderToggle = requireButton(root, "[data-play-toggle-files]");
  const tree = renderFileTree(
    requireElement(root, "[data-play-files]"),
    paths,
    open,
    (expanded) => {
      const label = expanded ? "Collapse all folders" : "Expand all folders";
      folderToggle.dataset["expanded"] = String(expanded);
      folderToggle.setAttribute("aria-label", label);
      folderToggle.title = label;
    },
  );
  editor.onNavigate((location) => {
    filename.textContent = location.path;
    tree.select(location.path);
  });
  folderToggle.addEventListener("click", () => tree.toggleFolders());
  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) {
      tree.destroy();
      editor.destroy();
    }
  });

  function open(path: string): void {
    filename.textContent = path;
    editor.open(path);
  }

  function edited(): ReadonlyArray<string> {
    return Object.keys(changedFiles(snapshot.files, editor.contents()));
  }

  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  function scheduleSave(): void {
    saved.textContent = "Editing";
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, saveDelayMs);
  }
  function save(): void {
    clearTimeout(saveTimer);
    writeEdits(store, snapshot.id, snapshot.files, editor.contents());
    const changed = edited();
    tree.markModified(changed);
    saved.textContent = changed.length > 0 ? "Edits saved in this browser" : "";
  }

  function setStatus(next: RunStatusValue): void {
    statusText.textContent = statusLabel(next);
    status.dataset["status"] = next;
    root.setAttribute("aria-busy", String(isBusy(next)));
  }

  workspace.hidden = false;
  actions.hidden = false;
  const firstPath = paths[0];
  if (firstPath) {
    open(firstPath);
  }
  tree.markModified(edited());
  if (edited().length > 0) {
    saved.textContent = "Edits saved in this browser";
  }

  resetButton.addEventListener("click", () => {
    if (
      edited().length > 0 &&
      !window.confirm("Discard your edits and restore the original files?")
    ) {
      return;
    }
    clearEdits(store, snapshot.id);
    editor.replaceAll(snapshot.files);
    tree.markModified([]);
    saved.textContent = "";
  });
  window.addEventListener("pagehide", save);

  const reason = unsupportedReason();
  if (reason) {
    showUnsupported(reason);
    return;
  }

  const terminal = createTerminal(terminalHost);
  const runtime = createRuntime(terminal, setStatus);

  function showUnsupported(message: string): void {
    setStatus(RunStatus.unsupported);
    runButton.disabled = true;
    terminalHost.hidden = true;
    renderFallback(notice, snapshot.id, message);
  }

  function run(): void {
    save();
    terminal.clear();
    runtime.run(editor.contents()).catch((error: unknown) => {
      runtime.stop();
      showUnsupported(
        `Node failed to boot: ${error instanceof Error ? error.message : String(error)}`,
      );
    });
  }

  runButton.addEventListener("click", run);
  root.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (!runButton.disabled) {
        run();
      }
    },
    { capture: true },
  );
  run();
}
