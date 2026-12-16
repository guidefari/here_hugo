import { cloneCommand } from "./clone-command";
import { requireButton, requireElement } from "./dom";
import type { Snapshot } from "./snapshot";
import { Schema } from "effect";

export function mountCloneMenu(
  root: HTMLElement,
  snapshot: Snapshot,
  contents: () => Readonly<Record<string, string>>,
): void {
  const isNode = Schema.is(Schema.instanceOf(Node));
  const menu = requireElement(root, "[data-play-clone]");
  const toggle = requireButton(root, "[data-play-clone-toggle]");
  const panel = requireElement(root, "[data-play-clone-panel]");
  const copy = requireButton(root, "[data-play-copy]");
  const download = requireButton(root, "[data-play-download]");
  const feedback = requireElement(root, "[data-play-clone-feedback]");
  const commandLabel = requireElement(root, "[data-play-command-label]");
  const commandField = root.querySelector<HTMLTextAreaElement>("textarea[data-play-command]");
  if (!commandField) {
    throw new Error("Missing clone command field");
  }

  const command = snapshot.published === false ? undefined : cloneCommand(snapshot.id);
  requireElement(root, "[data-play-clone-git]").hidden = command === undefined;
  requireElement(root, "[data-play-clone-unavailable]").hidden = command !== undefined;

  function close(): void {
    panel.hidden = true;
    feedback.textContent = "";
    commandLabel.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
  }

  toggle.addEventListener("click", () => {
    if (!panel.hidden) {
      return close();
    }
    panel.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
  });
  document.addEventListener("click", (event) => {
    if (!panel.hidden && isNode(event.target) && !menu.contains(event.target)) {
      close();
    }
  });
  menu.addEventListener("focusout", (event) => {
    if (isNode(event.relatedTarget) && !menu.contains(event.relatedTarget)) {
      close();
    }
  });
  menu.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !panel.hidden) {
      event.preventDefault();
      close();
      toggle.focus();
    }
  });

  const copyCommand = async () => {
    if (command === undefined) {
      return;
    }
    feedback.textContent = "Copying Git command…";
    try {
      await navigator.clipboard.writeText(command);
      commandLabel.hidden = true;
      feedback.textContent = "Git command copied.";
    } catch {
      commandField.value = command;
      commandLabel.hidden = false;
      feedback.textContent = "Copy failed. Select the command below and copy it manually.";
      if (!panel.hidden) {
        commandField.focus();
        commandField.select();
      }
    }
  };
  copy.addEventListener("click", () => {
    void copyCommand();
  });

  const downloadArchive = async () => {
    download.disabled = true;
    feedback.textContent = "Preparing ZIP…";
    try {
      const files = contents();
      const { downloadProject } = await import("./project-archive");
      downloadProject(snapshot.id, files);
      feedback.textContent = "ZIP download started.";
    } catch {
      feedback.textContent = "ZIP download failed. Please try again.";
    } finally {
      download.disabled = false;
    }
  };
  download.addEventListener("click", () => {
    void downloadArchive();
  });
}
