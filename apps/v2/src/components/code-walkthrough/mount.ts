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
      const observer = new MutationObserver(() => revealHighlight(this));
      observer.observe(this, { subtree: true, attributeFilter: ["class"] });
      const restore = () => {
        document.dispatchEvent(
          new CustomEvent(STEP_EVENT, { detail: readStep(location.href, total) }),
        );
      };
      window.addEventListener("popstate", restore);
      this.dispose = () => {
        window.removeEventListener("popstate", restore);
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
