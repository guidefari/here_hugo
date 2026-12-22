// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { watchBackLinks } from "./back-links";

let stop = () => {};

beforeEach(() => {
  history.replaceState(null, "", "#/artist");
  document.body.innerHTML = '<a href="#/saved" data-back>Back</a>';
});
afterEach(() => {
  stop();
  vi.restoreAllMocks();
});

const click = (init: MouseEventInit = {}) => {
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, ...init });
  document.querySelector("a")?.dispatchEvent(event);
  return event.defaultPrevented;
};

const move = (state: unknown) => {
  history.replaceState(state, "");
  window.dispatchEvent(new Event("hashchange"));
};

it("keeps the Saved link on a direct visit", () => {
  const back = vi.spyOn(history, "back").mockImplementation(() => {});
  stop = watchBackLinks(window);
  click();
  expect(back).not.toHaveBeenCalled();
});

it("goes back in history after in-app navigation and stops at the first entry", () => {
  const back = vi.spyOn(history, "back").mockImplementation(() => {});
  stop = watchBackLinks(window);
  const first: unknown = history.state;
  move(null);
  expect(click()).toBe(true);
  expect(back).toHaveBeenCalledTimes(1);
  move(first);
  click();
  expect(back).toHaveBeenCalledTimes(1);
});

it("remembers depth across a reload and leaves modified clicks to the browser", () => {
  const back = vi.spyOn(history, "back").mockImplementation(() => {});
  history.replaceState({ depth: 2 }, "");
  stop = watchBackLinks(window);
  for (const init of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { button: 1 }]) {
    expect(click(init)).toBe(false);
  }
  expect(back).not.toHaveBeenCalled();
  click();
  expect(back).toHaveBeenCalledTimes(1);
});
