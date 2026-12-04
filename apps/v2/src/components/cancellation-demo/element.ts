import { run as original } from "./original";
import { run as fetchOnly } from "./fetch-only";
import { run as typescript } from "./typescript";
import { run as effect } from "./effect";
import { fixture } from "./runtime";
import type { Event, Phase, Runner } from "./runtime";

const variants: ReadonlyMap<string, Runner> = new Map([
  ["original", original],
  ["fetch-only", fetchOnly],
  ["typescript", typescript],
  ["effect", effect],
]);

type Session = {
  readonly caller: AbortController;
  readonly lifetime: AbortController;
  readonly started: number;
  pending: Promise<void>;
  presetTimer?: ReturnType<typeof setTimeout>;
  left: boolean;
  finished: boolean;
  attempts: number;
  phase: Phase | "idle";
  cancelledDuring?: Phase | "idle";
};

class CancellationDemo extends HTMLElement {
  private variant = "original";
  private session: Session | undefined;
  private listeners?: AbortController;

  connectedCallback() {
    this.listeners?.abort();
    this.listeners = new AbortController();
    for (const button of this.querySelectorAll<HTMLButtonElement>("button")) {
      button.addEventListener("click", () => this.onButton(button), {
        signal: this.listeners.signal,
      });
    }
    this.reset();
  }

  disconnectedCallback() {
    this.listeners?.abort();
    this.dispose();
  }

  private node(selector: string): HTMLElement {
    const node = this.querySelector<HTMLElement>(selector);
    if (!node) {
      throw new Error(`Missing demo element: ${selector}`);
    }
    return node;
  }

  private text(selector: string, value: string) {
    this.node(selector).textContent = value;
  }

  private onButton(button: HTMLButtonElement) {
    if (button.disabled) {
      return;
    }
    if (button.dataset.variant) {
      this.variant = button.dataset.variant;
      this.reset();
      return;
    }
    const action = button.dataset.action;
    if (action === "leave") {
      this.leave();
    }
    if (action === "reset") {
      this.reset();
    }
    if (action === "run") {
      this.start();
    }
    if (action === "fetch" || action === "backoff") {
      this.start(action);
    }
  }

  private dispose() {
    const session = this.session;
    this.session = undefined;
    if (!session) {
      return;
    }
    clearTimeout(session.presetTimer);
    session.lifetime.abort();
  }

  private reset() {
    this.dispose();
    for (const button of this.querySelectorAll<HTMLButtonElement>("[data-variant]")) {
      button.disabled = false;
      button.setAttribute("aria-pressed", String(button.dataset.variant === this.variant));
    }
    for (const source of this.querySelectorAll<HTMLElement>("[data-source]")) {
      source.hidden = source.dataset.source !== this.variant;
    }
    for (const line of this.querySelectorAll(".line")) {
      line.classList.remove("active-line");
    }
    for (const button of this.querySelectorAll<HTMLButtonElement>("[data-action]")) {
      button.disabled = button.dataset.action === "leave";
    }
    this.node("[data-events]").replaceChildren();
    this.node("[data-screen]").classList.remove("screen-left");
    this.node(".operation-state").dataset.phase = "idle";
    this.text("[data-filename]", `${this.variant}.ts`);
    this.text("[data-screen-badge]", "Screen open");
    this.text("[data-product-state]", "Ready to load.");
    this.text("[data-attempts]", "0 attempts");
    this.text("[data-status]", "Ready. The code has not run yet.");
    this.text("[data-verdict]", "Try the original first, then compare the fixes.");
  }

  private start(preset?: "fetch" | "backoff") {
    this.reset();
    const runner = variants.get(this.variant);
    if (!runner) {
      return;
    }
    const session: Session = {
      caller: new AbortController(),
      lifetime: new AbortController(),
      started: performance.now(),
      pending: Promise.resolve(),
      left: false,
      finished: false,
      attempts: 0,
      phase: "idle",
    };
    this.session = session;
    for (const button of this.querySelectorAll<HTMLButtonElement>("[data-action]")) {
      button.disabled = ["run", "fetch", "backoff"].includes(button.dataset.action ?? "");
    }
    this.text("[data-product-state]", "Loading product…");
    this.text(
      "[data-verdict]",
      preset ? `The caller will leave during ${preset}.` : "Leave now, or wait for the backoff.",
    );
    const emit = (event: Event) => {
      if (this.session !== session) {
        return;
      }
      session.phase = event.phase;
      if (event.phase === "fetch") {
        session.attempts += 1;
      }
      this.record(session, event.detail, event.phase);
      this.text(
        "[data-attempts]",
        `${session.attempts} attempt${session.attempts === 1 ? "" : "s"}`,
      );
      this.text("[data-status]", event.detail);
      this.node(".operation-state").dataset.phase = event.phase;
      this.highlight(event.phase);
      if (preset === event.phase && !session.left && session.presetTimer === undefined) {
        session.presetTimer = setTimeout(() => this.leave(), 650);
      }
    };
    const demo = fixture(emit, session.lifetime.signal);
    if (matchMedia("(max-width: 800px)").matches) {
      this.node(".lab-grid").scrollIntoView({
        block: "start",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    }
    session.pending = runner(demo, { signal: session.caller.signal })
      .then(
        () => {
          if (this.session !== session) {
            return;
          }
          emit({
            phase: "complete",
            detail: session.left ? "Request completed after the caller left" : "Product loaded",
          });
          if (!session.left) {
            this.text("[data-product-state]", "Product loaded.");
          }
          this.text(
            "[data-verdict]",
            session.left
              ? "Wasted work: the request ran to completion with no caller."
              : "Completed normally. Run again and leave before completion.",
          );
        },
        () => {
          if (this.session !== session) {
            return;
          }
          if (session.caller.signal.aborted) {
            emit({
              phase: "aborted",
              detail: "Operation settled after cancellation; no further retries",
            });
            this.text(
              "[data-verdict]",
              this.variant === "fetch-only" && session.cancelledDuring === "backoff"
                ? "The backoff timer had to finish before cancellation settled. No second request started."
                : "Cancelled. The operation has settled; no request or retry wait remains.",
            );
          } else {
            emit({ phase: "failed", detail: "Operation failed" });
            this.text("[data-verdict]", "Unexpected failure. Reset to try again.");
          }
        },
      )
      .finally(() => {
        if (this.session !== session) {
          return;
        }
        session.finished = true;
        clearTimeout(session.presetTimer);
        for (const button of this.querySelectorAll<HTMLButtonElement>("[data-action]")) {
          button.disabled = button.dataset.action === "leave";
        }
      });
  }

  private leave() {
    const session = this.session;
    if (!session || session.left || session.finished) {
      return;
    }
    session.left = true;
    session.cancelledDuring = session.phase;
    clearTimeout(session.presetTimer);
    this.node("[data-screen]").classList.add("screen-left");
    this.text("[data-screen-badge]", "Screen closed");
    this.text("[data-product-state]", "The caller no longer wants this product.");
    const button = this.querySelector<HTMLButtonElement>('[data-action="leave"]');
    if (button) {
      button.disabled = true;
    }
    this.record(session, "Caller left; AbortController.abort() called", "left");
    this.text("[data-verdict]", "Cancellation requested. Watch whether the work actually stops.");
    session.caller.abort();
  }

  private record(session: Session, detail: string, phase: string) {
    const item = document.createElement("li");
    item.dataset.phase = phase;
    const time = document.createElement("time");
    time.textContent = `${((performance.now() - session.started) / 1000).toFixed(2)}s`;
    const label = document.createElement("span");
    label.textContent = detail;
    item.append(time, label);
    this.node("[data-events]").append(item);
  }

  private highlight(phase: Phase) {
    for (const line of this.querySelectorAll<HTMLElement>("[data-source]:not([hidden]) .line")) {
      const text = line.textContent ?? "";
      let active = false;
      if (phase === "fetch") {
        active = text.includes("demo.fetch");
      }
      if (phase === "backoff") {
        active = text.includes("await sleep") || text.includes("Schedule.spaced");
      }
      if (phase === "response" || phase === "complete") {
        active = text.includes("return response");
      }
      if (phase === "aborted") {
        active =
          text.includes("throwIfAborted") ||
          text.includes("signal?.aborted") ||
          text.includes("Effect.runPromise");
      }
      line.classList.toggle("active-line", active);
    }
    const source = this.node("[data-source]:not([hidden])");
    const activeLine = source.querySelector<HTMLElement>(".active-line");
    if (!activeLine) {
      return;
    }
    const sourceBounds = source.getBoundingClientRect();
    const lineBounds = activeLine.getBoundingClientRect();
    if (lineBounds.top < sourceBounds.top || lineBounds.bottom > sourceBounds.bottom) {
      source.scrollTo({
        top: source.scrollTop + lineBounds.top - sourceBounds.top - source.clientHeight / 3,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    }
  }
}

if (!customElements.get("cancellation-demo")) {
  customElements.define("cancellation-demo", CancellationDemo);
}
