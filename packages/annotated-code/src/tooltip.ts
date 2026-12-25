export interface TooltipSelectors {
  readonly tooltip: string;
  readonly activeAnchor: string;
}

const defaultSelectors: TooltipSelectors = {
  tooltip: ".walkthrough-tooltip",
  activeAnchor: ".walkthrough-hover.is-active",
};

export function placeTooltip(root: ParentNode, selectors: TooltipSelectors = defaultSelectors) {
  const tooltip = root.querySelector<HTMLElement>(selectors.tooltip);
  const anchor = root.querySelector<HTMLElement>(selectors.activeAnchor);
  if (!tooltip || tooltip.hidden || !anchor) {
    return;
  }
  const target = anchor.getBoundingClientRect();
  const margin = 8;
  const { width, height } = tooltip.getBoundingClientRect();
  const below = target.bottom + 6;
  const top = below + height + margin > innerHeight ? target.top - height - 6 : below;
  const left = Math.min(Math.max(margin, target.left), innerWidth - width - margin);
  tooltip.style.setProperty("--tooltip-top", `${Math.max(margin, top)}px`);
  tooltip.style.setProperty("--tooltip-left", `${Math.max(margin, left)}px`);
}

export function listenForTypeDismissal(
  root: HTMLElement,
  dismiss: (key: string) => void,
  selectors: TooltipSelectors = defaultSelectors,
) {
  const document = root.ownerDocument;
  const active = () => root.querySelector<HTMLElement>(selectors.activeAnchor);
  const outside = (event: Event) => {
    const anchor = active();
    const key = anchor?.dataset.hoverKey;
    if (!anchor || key === undefined) {
      return;
    }
    const path = event.composedPath();
    const tooltip = root.querySelector(selectors.tooltip);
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
