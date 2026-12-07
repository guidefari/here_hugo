import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Window } from "happy-dom";

// Execute the component's actual client script, not a second implementation.
const component = readFileSync(new URL("./SearchModal.astro", import.meta.url), "utf8");
const script = component.match(/<script>([\s\S]*?)<\/script>/)?.[1];
if (!script) {
  throw new Error("SearchModal client script is missing");
}
const markup = component.slice(component.indexOf("<dialog"), component.indexOf("<style>"));

const present = <T>(value: T | null | undefined): T => {
  if (value === null || value === undefined) {
    throw new Error("Missing search fixture");
  }
  return value;
};

let window: Window;
let mountedRoots: Array<unknown>;
let pagefind: ReturnType<typeof vi.fn>;
let destroy: ReturnType<typeof vi.fn>;
const render = () => {
  const body = window.document.createElement("body");
  body.innerHTML = "<button data-search-toggle><span>Search</span></button>" + markup;
  window.document.body.replaceWith(body);
  return present(window.document.querySelector("dialog"));
};
const lifecycle = (name: string) => window.document.dispatchEvent(new window.Event(name));
const key = (key: string, options = {}) => {
  const event = new window.KeyboardEvent("keydown", { key, cancelable: true, ...options });
  window.document.dispatchEvent(event);
  return event;
};
const clickSearch = () =>
  present(window.document.querySelector("[data-search-toggle] span")).dispatchEvent(
    new window.MouseEvent("click", { bubbles: true, cancelable: true }),
  );

beforeEach(() => {
  window = new Window();
  destroy = vi.fn();
  mountedRoots = [];
  // PagefindUI is invoked with new, so the mock must be constructible.
  // eslint-disable-next-line prefer-arrow-callback
  pagefind = vi.fn(function (options: { element: unknown }) {
    mountedRoots.push(options.element);
    return { destroy };
  });
  Object.assign(window, { PagefindUI: pagefind });
  render();
  window.eval(script);
  lifecycle("DOMContentLoaded");
});
afterEach(async () => {
  await window.happyDOM.close();
});

describe("SearchModal client lifecycle", () => {
  it("releases the outgoing dialog before Astro swaps the body and binds the new one", () => {
    const outgoing = present(window.document.querySelector("dialog"));
    const showModal = outgoing.showModal.bind(outgoing);
    const staleOpen = vi.spyOn(outgoing, "showModal");
    const connectedAtOpen: Array<boolean> = [];
    staleOpen.mockImplementation(() => {
      connectedAtOpen.push(outgoing.isConnected);
      showModal();
    });
    lifecycle("astro:before-swap");
    const incoming = render();
    expect(outgoing.isConnected).toBe(false);
    // No old page listener should handle input during the swap either.
    key("k", { ctrlKey: true });
    expect(connectedAtOpen).not.toContain(false);
    expect(staleOpen).not.toHaveBeenCalled();
    lifecycle("astro:after-swap");
    lifecycle("astro:page-load");
    expect(key("K", { metaKey: true }).defaultPrevented).toBe(true);
    expect(incoming.open).toBe(true);
    expect(staleOpen).not.toHaveBeenCalled();
    expect(pagefind).toHaveBeenCalledTimes(1);
    expect(mountedRoots[0]).toBe(incoming.querySelector("[data-pagefind-ui]"));
  });

  it("makes repeated page-load initialization idempotent and initializes Pagefind once per dialog", () => {
    const dialog = present(window.document.querySelector("dialog"));
    lifecycle("astro:page-load");
    lifecycle("astro:page-load");
    key("k", { ctrlKey: true });
    expect(dialog.open).toBe(true);
    key("k", { ctrlKey: true });
    expect(dialog.open).toBe(false);
    clickSearch();
    clickSearch(); // showModal on an already-modal dialog is allowed; do not model it as an error.
    expect(dialog.open).toBe(true);
    expect(pagefind).toHaveBeenCalledTimes(1);
    expect(window.document.querySelectorAll('link[href="/pagefind/pagefind-ui.css"]')).toHaveLength(
      1,
    );
  });

  it("supports keyboard, nested toggle buttons, Escape, close form, and reopening", () => {
    const dialog = present(window.document.querySelector("dialog"));
    key("k");
    expect(dialog.open).toBe(false);
    clickSearch();
    expect(dialog.open).toBe(true);
    key("Escape");
    expect(dialog.open).toBe(false);
    key("k", { metaKey: true });
    expect(dialog.open).toBe(true);
    present(dialog.querySelector("button")).click();
    expect(dialog.open).toBe(false);
    clickSearch();
    expect(dialog.open).toBe(true);
    expect(pagefind).toHaveBeenCalledTimes(1);
  });

  it("cleans up Pagefind on navigation, tolerates a page without a dialog, and initializes on return", () => {
    clickSearch();
    lifecycle("astro:before-swap");
    expect(destroy).toHaveBeenCalledTimes(1);
    window.document.body.innerHTML = "<p>No search here</p>";
    lifecycle("astro:page-load");
    key("k", { ctrlKey: true });
    const dialog = render();
    lifecycle("astro:page-load");
    clickSearch();
    expect(dialog.open).toBe(true);
    expect(pagefind).toHaveBeenCalledTimes(2);
    expect(destroy).toHaveBeenCalledTimes(1);
  });
});
