import { expect, it } from "@effect/vitest";
import { Window } from "happy-dom";
import { populateGlobal } from "vitest/runtime";
import { listenForTypeDismissal } from "./type-dismissal";

it("keeps taps inside the symbol and tooltip, dismisses outside without consuming input, and cleans up", () => {
  const window = new Window();
  const globals = populateGlobal(globalThis, window);
  try {
    const document = globalThis.document;
    document.body.innerHTML = `
    <section>
      <button class="walkthrough-hover is-active" data-hover-key="first"><span>first</span></button>
      <button class="walkthrough-hover" data-hover-key="second">second</button>
      <div class="walkthrough-tooltip"><code>type</code></div>
      <button class="control">control</button>
    </section>
    <button class="outside">outside</button>
  `;
    const root = document.querySelector("section");
    const anchor = document.querySelector(".walkthrough-hover");
    const second = document.querySelectorAll(".walkthrough-hover")[1];
    const symbolText = document.querySelector("span");
    const tooltipText = document.querySelector("code");
    const control = document.querySelector(".control");
    const outside = document.querySelector(".outside");
    if (!root || !anchor || !second || !symbolText || !tooltipText || !control || !outside) {
      throw new Error("Missing dismissal fixture");
    }
    const dismissed: Array<string> = [];
    const stop = listenForTypeDismissal(root, (key) => dismissed.push(key));
    const pointer = (target: typeof anchor) => {
      const event = new PointerEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        pointerType: "touch",
      });
      expect(target.dispatchEvent(event)).toBe(true);
      expect(event.defaultPrevented).toBe(false);
    };
    pointer(symbolText);
    pointer(tooltipText);
    expect(dismissed).toEqual([]);
    pointer(control);
    pointer(outside);
    expect(dismissed).toEqual(["first", "first"]);
    let clicks = 0;
    outside.addEventListener("click", () => clicks++);
    outside.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(clicks).toBe(1);
    pointer(second);
    anchor.classList.remove("is-active");
    second.classList.add("is-active");
    pointer(second);
    pointer(tooltipText);
    expect(dismissed).toEqual(["first", "first", "first"]);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(dismissed).toEqual(["first", "first", "first", "second"]);
    stop();
    pointer(outside);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(dismissed).toEqual(["first", "first", "first", "second"]);
  } finally {
    for (const key of globals.keys) {
      Reflect.deleteProperty(globalThis, key);
    }
    for (const [key, value] of globals.originals) {
      Reflect.set(globalThis, key, value);
    }
  }
});
