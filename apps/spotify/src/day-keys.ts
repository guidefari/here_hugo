const editing = "input, select, textarea, [contenteditable]";

const step = (key: "[" | "]") => {
  document.querySelector<HTMLAnchorElement>(`#app .day-step[aria-keyshortcuts="${key}"]`)?.click();
};

const onKey = (event: KeyboardEvent) => {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) {
    return;
  }
  if (document.activeElement?.closest(editing)) {
    return;
  }
  if (event.key === "[" || event.key === "]") {
    step(event.key);
  }
  if (event.key === "Escape") {
    document.querySelector<HTMLAnchorElement>("#app .now-close")?.click();
  }
};

export function watchDayKeys(target: Document) {
  target.addEventListener("keydown", onKey);
  return () => target.removeEventListener("keydown", onKey);
}
