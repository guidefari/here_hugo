import { Effect, Exit, Fiber, Layer, Schema } from "effect";
import { BrowserHost } from "effect/ui/html";
import { CodeWalkthrough } from "./component";
import { Walkthrough } from "./schema";
import { SeriesNav } from "./series-nav";
import { listenForTypeDismissal, TYPE_DISMISS_EVENT } from "./type-dismissal";
import { readStep, STEP_EVENT, withStep } from "./url-state";

const highlightedRows = (root: HTMLElement) => {
  const output = root.querySelector<HTMLElement>(".walkthrough-line:has(.execution-output-line)");
  const lines =
    output && !root.querySelector(".walkthrough-hover.is-referenced")
      ? [output]
      : [...root.querySelectorAll<HTMLElement>(".walkthrough-line.is-highlighted")];
  return lines.flatMap((line) => {
    const row = Number(line.dataset.visualRow);
    return line.dataset.extraRows ? [row, row + Number(line.dataset.extraRows)] : [row];
  });
};

function revealHighlight(root: HTMLElement, rows: ReadonlyArray<number>) {
  const pane = root.querySelector<HTMLElement>(".walkthrough-code-scroll");
  const pre = root.querySelector<HTMLElement>(".walkthrough-code");
  if (!pane || !pre || rows.length === 0) {
    return;
  }
  const style = getComputedStyle(pre);
  const lineHeight = Number.parseFloat(style.lineHeight);
  const padding =
    Number.parseFloat(getComputedStyle(pre.querySelector(".walkthrough-line") ?? pre).top) || 0;
  const top = (Math.min(...rows) - 1) * lineHeight + padding;
  const bottom = Math.max(...rows) * lineHeight + padding;
  if (top >= pane.scrollTop && bottom <= pane.scrollTop + pane.clientHeight) {
    return;
  }
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  pane.scrollTo({ top: Math.max(0, top - lineHeight * 2), behavior: reduced ? "auto" : "smooth" });
}

function placeTooltip(root: HTMLElement) {
  const tooltip = root.querySelector<HTMLElement>(".walkthrough-tooltip");
  const anchor = root.querySelector<HTMLElement>(".walkthrough-hover.is-active");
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

export function mountPlayers() {
  if (customElements.get("code-walkthrough-player")) {
    return;
  }

  let playerId = 0;
  class WalkthroughPlayer extends HTMLElement {
    private dispose: (() => void) | undefined;

    connectedCallback() {
      const serialized = this.dataset.walkthrough;
      if (!serialized || this.dispose) {
        return;
      }
      const props = Schema.decodeUnknownExit(Schema.fromJsonString(Walkthrough))(serialized);
      if (Exit.isFailure(props)) {
        return;
      }

      const total = props.value.frames.length;
      const start = readStep(location.href, total);
      const canonical = withStep(location.href, start);
      if (canonical !== location.href) {
        history.replaceState(history.state, "", canonical);
      }

      this.replaceChildren();
      const typeDismissEvent = `${TYPE_DISMISS_EVENT}:${playerId++}`;
      const presentation = this.hasAttribute("data-presentation");
      const seriesExit = this.dataset.series
        ? Schema.decodeUnknownExit(Schema.fromJsonString(SeriesNav))(this.dataset.series)
        : undefined;
      const series = seriesExit && Exit.isSuccess(seriesExit) ? seriesExit.value : undefined;
      const fiber = BrowserHost.mount(
        CodeWalkthrough,
        { ...props.value, start, typeDismissEvent, presentation, series },
        this,
      ).pipe(Layer.launch, Effect.runFork);
      let focused = false;
      let lastFocused: Element | null = null;
      const rememberFocus = () => {
        lastFocused = this.ownerDocument.activeElement;
      };
      this.addEventListener("focusin", rememberFocus);
      const recoverFocus = (event: FocusEvent) => {
        const target = event.target;
        if (
          presentation &&
          event.relatedTarget === null &&
          Schema.is(Schema.instanceOf(HTMLElement))(target) &&
          target.matches(":disabled")
        ) {
          this.querySelector<HTMLElement>(".code-walkthrough")?.focus({ preventScroll: true });
        }
      };
      this.addEventListener("focusout", recoverFocus);
      let revealed: HTMLElement | null = null;
      let revealedRows = "";
      let output: HTMLElement | null = null;
      let outputHeight = 0;
      let following = true;
      let followedStep = location.search;
      const within = (event: Event, selector: string) => {
        const path = event.composedPath();
        return [...this.querySelectorAll(selector)].some((element) => path.includes(element));
      };
      const stopFollowing = (event: Event) => {
        if (within(event, ".walkthrough-code-scroll")) {
          following = false;
        }
      };
      const resumeFollowing = (event: Event) => {
        if (within(event, ".walkthrough-run-plot, .pool-history, .walkthrough-transport")) {
          following = true;
          revealedRows = "";
        }
      };
      this.addEventListener("wheel", stopFollowing, { passive: true });
      this.addEventListener("touchmove", stopFollowing, { passive: true });
      this.addEventListener("pointerdown", stopFollowing);
      this.addEventListener("keydown", stopFollowing);
      this.addEventListener("pointerover", resumeFollowing);
      this.addEventListener("click", resumeFollowing);
      const synchronize = () => {
        const region = this.querySelector<HTMLElement>(".code-walkthrough");
        const removedFocus =
          lastFocused !== null &&
          !lastFocused.isConnected &&
          this.ownerDocument.activeElement === this.ownerDocument.body;
        if (presentation && region && (!focused || removedFocus)) {
          focused = true;
          region.focus({ preventScroll: true });
        }
        if (location.search !== followedStep) {
          followedStep = location.search;
          following = true;
        }
        const rows = highlightedRows(this);
        if (rows.join(",") !== revealedRows) {
          revealedRows = rows.join(",");
          if (following) {
            revealHighlight(this, rows);
          }
        }
        placeTooltip(this);
        const log = this.querySelector<HTMLElement>(".execution-output-lines");
        if (log) {
          const atEnd = log !== output || log.scrollTop + log.clientHeight >= outputHeight - 4;
          if (atEnd && this.ownerDocument.activeElement !== log) {
            log.scrollTop = log.scrollHeight;
          }
          outputHeight = log.scrollHeight;
        } else {
          outputHeight = 0;
        }
        output = log;
        const notes = this.querySelector<HTMLElement>(".walkthrough-step");
        const latest =
          notes?.querySelector<HTMLElement>(".walkthrough-prose-paragraph.is-current") ?? null;
        if (notes && latest !== revealed) {
          revealed = latest;
          if (latest) {
            const pane = notes.getBoundingClientRect();
            const paragraph = latest.getBoundingClientRect();
            if (paragraph.bottom > pane.bottom || paragraph.top < pane.top) {
              notes.scrollTo({
                top:
                  notes.scrollTop +
                  paragraph.top -
                  pane.top -
                  Number.parseFloat(getComputedStyle(notes).paddingTop),
                behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
                  ? "auto"
                  : "smooth",
              });
            }
          }
        }
      };
      const observer = new MutationObserver(synchronize);
      observer.observe(this, {
        subtree: true,
        childList: true,
        attributeFilter: ["class", "hidden", "aria-current"],
      });
      synchronize();
      const reposition = () => placeTooltip(this);
      window.addEventListener("scroll", reposition, { capture: true, passive: true });
      window.addEventListener("resize", reposition);
      const restore = () => {
        document.dispatchEvent(
          new CustomEvent(STEP_EVENT, { detail: readStep(location.href, total) }),
        );
      };
      const followStep = (event: MouseEvent) => {
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          !Schema.is(Schema.instanceOf(Element))(event.target)
        ) {
          return;
        }
        const link = event.target.closest<HTMLAnchorElement>('a[href^="?step="]');
        if (!link || link.target || link.hasAttribute("download")) {
          return;
        }
        event.preventDefault();
        const next = withStep(location.href, readStep(link.href, total));
        if (next !== location.href) {
          history.pushState(history.state, "", next);
        }
        restore();
      };
      this.addEventListener("click", followStep);
      window.addEventListener("popstate", restore);
      const stopTypeDismissal = listenForTypeDismissal(this, (key) => {
        this.ownerDocument.dispatchEvent(new CustomEvent(typeDismissEvent, { detail: key }));
      });
      this.dispose = () => {
        this.removeEventListener("focusin", rememberFocus);
        this.removeEventListener("focusout", recoverFocus);
        this.removeEventListener("wheel", stopFollowing);
        this.removeEventListener("touchmove", stopFollowing);
        this.removeEventListener("pointerdown", stopFollowing);
        this.removeEventListener("keydown", stopFollowing);
        this.removeEventListener("pointerover", resumeFollowing);
        this.removeEventListener("click", resumeFollowing);
        this.removeEventListener("click", followStep);
        stopTypeDismissal();
        window.removeEventListener("popstate", restore);
        window.removeEventListener("scroll", reposition, { capture: true });
        window.removeEventListener("resize", reposition);
        observer.disconnect();
        Effect.runFork(Fiber.interrupt(fiber));
      };
    }

    disconnectedCallback() {
      this.dispose?.();
      this.dispose = undefined;
    }
  }

  customElements.define("code-walkthrough-player", WalkthroughPlayer);
}
