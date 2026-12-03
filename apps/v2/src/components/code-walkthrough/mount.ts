import { Effect, Exit, Fiber, Layer, Schema } from "effect";
import { BrowserHost } from "effect/ui/html";
import { CodeWalkthrough } from "./component";
import { Walkthrough } from "./schema";
import { readStep, STEP_EVENT, withStep } from "./url-state";

function revealHighlight(root: HTMLElement) {
  const pane = root.querySelector<HTMLElement>(".walkthrough-code-scroll");
  const pre = root.querySelector<HTMLElement>(".walkthrough-code");
  const rows = [...root.querySelectorAll(".walkthrough-line.is-highlighted")].map((line) =>
    Number(line.querySelector(".walkthrough-line-number")?.textContent),
  );
  if (!pane || !pre || rows.length === 0) {
    return;
  }
  const style = getComputedStyle(pre);
  const lineHeight = Number.parseFloat(style.lineHeight);
  const padding = Number.parseFloat(style.getPropertyValue("--code-pad")) || 0;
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
      const fiber = BrowserHost.mount(CodeWalkthrough, { ...props.value, start }, this).pipe(
        Layer.launch,
        Effect.runFork,
      );
      const observer = new MutationObserver(() => {
        revealHighlight(this);
        placeTooltip(this);
      });
      observer.observe(this, { subtree: true, attributeFilter: ["class", "hidden"] });
      const reposition = () => placeTooltip(this);
      window.addEventListener("scroll", reposition, { capture: true, passive: true });
      window.addEventListener("resize", reposition);
      const restore = () => {
        document.dispatchEvent(
          new CustomEvent(STEP_EVENT, { detail: readStep(location.href, total) }),
        );
      };
      window.addEventListener("popstate", restore);
      this.dispose = () => {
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
