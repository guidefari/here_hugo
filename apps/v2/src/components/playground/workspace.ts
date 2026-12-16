import { requireButton, requireElement } from "./dom";
import { mountCloneMenu } from "./clone-menu";
import { createEditor } from "./editor";
import type { SourceLocation } from "./editor-contract";
import { applyEdits, browserStore, changedFiles, clearEdits, readEdits, writeEdits } from "./edits";
import { renderFallback, unsupportedReason } from "./fallback";
import { renderFileTree } from "./file-tree-view";
import { createRuntime } from "./runtime";
import { orderedPaths } from "./snapshot";
import type { Snapshot } from "./snapshot";
import { RunStatus, isBusy, statusLabel } from "./status";
import type { RunStatusValue } from "./status";
import { createTerminal } from "./terminal";
import { mountWorkspaceTools } from "./mount-workspace-tools";
import { reportCrash } from "@here/telemetry";
import { recordPlaygroundAction, startPlaygroundOperation } from "./telemetry";

const saveDelayMs = 400;

export async function mountWorkspace(root: HTMLElement, snapshot: Snapshot): Promise<void> {
  const observation = startPlaygroundOperation("workspace");
  try {
    await initializeWorkspace(root, snapshot);
    observation.finish("success", { files: Object.keys(snapshot.files).length });
  } catch (error) {
    observation.finish("failed");
    if (error instanceof Error) {
      reportCrash(error);
    }
    throw error;
  }
}

async function initializeWorkspace(root: HTMLElement, snapshot: Snapshot): Promise<void> {
  const workspace = requireElement(root, "[data-play-workspace]");
  const actions = requireElement(root, "[data-play-actions]");
  const status = requireElement(root, "[data-play-status]");
  const statusText = requireElement(root, "[data-play-status-text]");
  const notice = requireElement(root, "[data-play-notice]");
  const terminalHost = requireElement(root, "[data-play-terminal]");
  const runButton = requireButton(root, "[data-play-run]");
  const preparing = requireElement(root, "[data-play-preparing]");
  const resetButton = requireButton(root, "[data-play-reset]");

  const store = browserStore();
  const paths = orderedPaths(snapshot);
  const cursor = requireElement(root, "[data-play-cursor]");
  const saved = requireElement(root, "[data-play-saved]");
  const typeStatus = requireElement(root, "[data-play-types]");
  const typeLoading = startPlaygroundOperation("types");
  const editor = await createEditor(
    requireElement(root, "[data-play-editor]"),
    applyEdits(snapshot.files, readEdits(store, snapshot.id)),
    scheduleSave,
    (message) => {
      typeStatus.textContent = message;
    },
  ).catch((error: unknown) => {
    typeLoading.finish("failed");
    throw error;
  });
  mountCloneMenu(root, snapshot, () => editor.contents());
  void editor.ready.then(
    () => typeLoading.finish(),
    (error: unknown) => {
      typeLoading.finish("unavailable");
      if (error instanceof Error) {
        reportCrash(error);
      }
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
  folderToggle.disabled = !tree.hasFolders;
  const tools = mountWorkspaceTools(
    {
      tools: requireElement(root, "[data-play-tools]"),
      tabs: requireElement(root, "[data-play-tabs]"),
    },
    snapshot,
    editor,
    tree,
  );
  editor.onNavigate((location) => {
    tree.select(location.path);
    showCursor(location);
  });
  editor.onCursor((location) => {
    showCursor(location);
    tools.movedCursor(location);
  });
  folderToggle.addEventListener("click", () => tree.toggleFolders());

  function showCursor(location: SourceLocation): void {
    cursor.textContent = `Ln ${location.line}, Col ${location.column}`;
  }

  function open(path: string): void {
    editor.open(path);
  }

  function edited(): ReadonlyArray<string> {
    return Object.keys(changedFiles(snapshot.files, editor.contents()));
  }

  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  function scheduleSave(): void {
    tools.changed();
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
    preparing.hidden = next !== RunStatus.booting && next !== RunStatus.installing;
    preparing.textContent = statusLabel(next);
    statusText.textContent = statusLabel(next);
    status.dataset["status"] = next;
    terminalHost.setAttribute("aria-busy", String(isBusy(next)));
  }

  requireElement(root, "[data-play-loading]").hidden = true;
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
    recordPlaygroundAction("reset");
    editor.replaceAll(snapshot.files);
    tools.changed();
    tree.markModified([]);
    saved.textContent = "";
  });
  window.addEventListener("pagehide", (event) => {
    typeLoading.finish("cancelled");
    save();
    if (!event.persisted) {
      tools.destroy();
      tree.destroy();
      editor.destroy();
    }
  });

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
