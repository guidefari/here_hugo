import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";
import { Window } from "happy-dom";
import { populateGlobal } from "vitest/runtime";
import { installSearchModal } from "./search-modal";

const component = readFileSync(new URL("./SearchModal.astro", import.meta.url), "utf8");
const markup = component.slice(component.indexOf("<dialog"), component.indexOf("<style>"));

const present = <T>(value: T | null | undefined): T => {
  if (value === null || value === undefined) {
    throw new Error("Missing search fixture");
  }
  return value;
};

let happyWindow: Window;
let globals: ReturnType<typeof populateGlobal>;
let uninstall: () => void;
let mountedRoots: Array<HTMLElement>;
let failNextLoad: boolean;
let destroy: Mock<() => void>;
let pagefind: ReturnType<typeof createPagefind>;

const createPagefind = () =>
  vi.fn(
    class {
      destroy = destroy;
      constructor(options: { element: HTMLElement }) {
        if (failNextLoad) {
          failNextLoad = false;
          throw new Error("Pagefind failed");
        }
        mountedRoots.push(options.element);
      }
    },
  );

const render = () => {
  const body = document.createElement("body");
  body.innerHTML = "<button data-search-toggle><span>Search</span></button>" + markup;
  document.body.replaceWith(body);
  return present(document.querySelector("dialog"));
};
const lifecycle = (name: string) => document.dispatchEvent(new Event(name));
const key = (key: string, options = {}) => {
  const event = new KeyboardEvent("keydown", { key, cancelable: true, ...options });
  document.dispatchEvent(event);
  return event;
};
const clickSearch = () =>
  present(document.querySelector("[data-search-toggle] span")).dispatchEvent(
    new MouseEvent("click", { bubbles: true, cancelable: true }),
  );
const settle = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

beforeEach(() => {
  happyWindow = new Window();
  globals = populateGlobal(globalThis, happyWindow);
  destroy = vi.fn();
  mountedRoots = [];
  failNextLoad = false;
  pagefind = createPagefind();
  window.PagefindUI = pagefind;
  render();
  uninstall = installSearchModal();
  lifecycle("DOMContentLoaded");
});

afterEach(async () => {
  uninstall();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  for (const key of globals.keys) {
    Reflect.deleteProperty(globalThis, key);
  }
  for (const [key, value] of globals.originals) {
    Reflect.set(globalThis, key, value);
  }
  await happyWindow.happyDOM.close();
});

describe("SearchModal client lifecycle", () => {
  it("releases the outgoing dialog before Astro swaps the body and binds the new one", async () => {
    const outgoing = present(document.querySelector("dialog"));
    const staleOpen = vi.spyOn(outgoing, "showModal");
    lifecycle("astro:before-swap");
    const incoming = render();
    expect(outgoing.isConnected).toBe(false);
    key("k", { ctrlKey: true });
    expect(staleOpen).not.toHaveBeenCalled();
    lifecycle("astro:after-swap");
    lifecycle("astro:page-load");
    expect(key("K", { metaKey: true }).defaultPrevented).toBe(true);
    await settle();
    expect(incoming.open).toBe(true);
    expect(staleOpen).not.toHaveBeenCalled();
    expect(pagefind).toHaveBeenCalledTimes(1);
    expect(mountedRoots[0]).toBe(incoming.querySelector("[data-pagefind-ui]"));
  });

  it("makes repeated page-load initialization idempotent and initializes Pagefind once per dialog", async () => {
    const dialog = present(document.querySelector("dialog"));
    lifecycle("astro:page-load");
    lifecycle("astro:page-load");
    key("k", { ctrlKey: true });
    expect(dialog.open).toBe(true);
    key("k", { ctrlKey: true });
    expect(dialog.open).toBe(false);
    clickSearch();
    clickSearch();
    expect(dialog.open).toBe(true);
    await settle();
    expect(pagefind).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll('link[href="/pagefind/pagefind-ui.css"]')).toHaveLength(1);
  });

  it("supports keyboard, nested toggle buttons, Escape, close form, and reopening", async () => {
    const dialog = present(document.querySelector("dialog"));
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
    await settle();
    expect(pagefind).toHaveBeenCalledTimes(1);
  });

  it("cleans up Pagefind on navigation, tolerates a page without a dialog, and initializes on return", async () => {
    clickSearch();
    await settle();
    lifecycle("astro:before-swap");
    expect(destroy).toHaveBeenCalledTimes(1);
    document.body.innerHTML = "<p>No search here</p>";
    lifecycle("astro:page-load");
    key("k", { ctrlKey: true });
    const dialog = render();
    lifecycle("astro:page-load");
    clickSearch();
    await settle();
    expect(dialog.open).toBe(true);
    expect(pagefind).toHaveBeenCalledTimes(2);
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it("drops a Pagefind load that finishes after navigating away", async () => {
    Reflect.deleteProperty(window, "PagefindUI");
    const load = Promise.withResolvers<void>();
    vi.doMock("/pagefind/pagefind-ui.js", async () => {
      await load.promise;
      window.PagefindUI = pagefind;
      return {};
    });
    const error = vi.spyOn(globalThis, "reportError").mockImplementation(() => {});
    clickSearch();
    lifecycle("astro:before-swap");
    load.resolve();
    await vi.waitFor(() => expect(window.PagefindUI).toBe(pagefind));
    await settle();
    expect(pagefind).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    vi.doUnmock("/pagefind/pagefind-ui.js");
  });

  it("shows a retry message after a failed load and retries on the next open", async () => {
    vi.stubEnv("DEV", false);
    const error = vi.spyOn(globalThis, "reportError").mockImplementation(() => {});
    const dialog = present(document.querySelector("dialog"));
    const root = present(dialog.querySelector("[data-pagefind-ui]"));
    failNextLoad = true;
    clickSearch();
    await settle();
    expect(error).toHaveBeenCalledTimes(1);
    expect(root.textContent).toBe("Search couldn't load. Try again.");
    key("Escape");
    clickSearch();
    await settle();
    expect(pagefind).toHaveBeenCalledTimes(2);
    expect(mountedRoots).toEqual([root]);
    expect(root.textContent).toBe("");
  });

  it("explains how to enable search when loading fails in dev", async () => {
    vi.stubEnv("DEV", true);
    vi.spyOn(globalThis, "reportError").mockImplementation(() => {});
    failNextLoad = true;
    clickSearch();
    await settle();
    expect(document.querySelector("[data-pagefind-ui]")?.textContent).toContain(
      "Search is not available in dev mode",
    );
  });
});
