import { requireButton, requireElement } from "./dom";
import { createEditor } from "./editor";
import { applyEdits, browserStore, changedFiles, clearEdits, readEdits, writeEdits } from "./edits";
import { renderFallback, unsupportedReason } from "./fallback";
import { renderFileTabs } from "./file-tabs";
import { createRuntime } from "./runtime";
import { orderedPaths } from "./snapshot";
import type { Snapshot } from "./snapshot";
import { RunStatus, isBusy, statusLabel } from "./status";
import type { RunStatusValue } from "./status";
import { createTerminal } from "./terminal";

const saveDelayMs = 400;

export function mountWorkspace(root: HTMLElement, snapshot: Snapshot): void {
  const workspace = requireElement(root, "[data-play-workspace]");
  const actions = requireElement(root, "[data-play-actions]");
  const status = requireElement(root, "[data-play-status]");
  const notice = requireElement(root, "[data-play-notice]");
  const terminalHost = requireElement(root, "[data-play-terminal]");
  const runButton = requireButton(root, "[data-play-run]");
  const resetButton = requireButton(root, "[data-play-reset]");

  const store = browserStore();
  const paths = orderedPaths(snapshot);
  const editor = createEditor(
    requireElement(root, "[data-play-editor]"),
    applyEdits(snapshot.files, readEdits(store, snapshot.id)),
    scheduleSave,
  );
  const tabs = renderFileTabs(requireElement(root, "[data-play-files]"), paths, (path) =>
    editor.open(path),
  );

  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  function scheduleSave(): void {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, saveDelayMs);
  }
  function save(): void {
    clearTimeout(saveTimer);
    writeEdits(store, snapshot.id, snapshot.files, editor.contents());
  }

  function setStatus(next: RunStatusValue): void {
    status.textContent = statusLabel(next);
    status.dataset["status"] = next;
    root.setAttribute("aria-busy", String(isBusy(next)));
  }

  workspace.hidden = false;
  actions.hidden = false;
  const firstPath = paths[0];
  if (firstPath) {
    editor.open(firstPath);
    tabs.select(firstPath);
  }

  resetButton.addEventListener("click", () => {
    const edited = Object.keys(changedFiles(snapshot.files, editor.contents())).length > 0;
    if (edited && !window.confirm("Discard your edits and restore the original files?")) return;
    clearEdits(store, snapshot.id);
    editor.replaceAll(snapshot.files);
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
  workspace.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      run();
    }
  });
  run();
}
