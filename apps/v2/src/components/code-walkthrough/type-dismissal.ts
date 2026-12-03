export const TYPE_DISMISS_EVENT = "walkthrough:dismiss-type";

export function listenForTypeDismissal(root: HTMLElement, dismiss: (key: string) => void) {
  const document = root.ownerDocument;
  const active = () => root.querySelector<HTMLElement>(".walkthrough-hover.is-active");
  const outside = (event: Event) => {
    const anchor = active();
    const key = anchor?.dataset.hoverKey;
    if (!anchor || key === undefined) {
      return;
    }
    const path = event.composedPath();
    const tooltip = root.querySelector(".walkthrough-tooltip");
    if (path.includes(anchor) || (tooltip !== null && path.includes(tooltip))) {
      return;
    }
    dismiss(key);
  };
  const escape = (event: KeyboardEvent) => {
    const key = active()?.dataset.hoverKey;
    if (event.key === "Escape" && key !== undefined) {
      dismiss(key);
    }
  };
  document.addEventListener("pointerdown", outside, { capture: true, passive: true });
  document.addEventListener("keydown", escape);
  return () => {
    document.removeEventListener("pointerdown", outside, { capture: true });
    document.removeEventListener("keydown", escape);
  };
}
