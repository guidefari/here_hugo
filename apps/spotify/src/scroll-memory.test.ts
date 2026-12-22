// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { isReturning, watchScroll } from "./scroll-memory";

let stop = () => {};
let frames: Array<() => void> = [];
let height = 3000;
let top = 0;

beforeEach(() => {
  frames = [];
  height = 3000;
  top = 0;
  sessionStorage.clear();
  history.replaceState({ depth: 0 }, "");
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((run) =>
    frames.push(() => run(performance.now())),
  );
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {
    frames = [];
  });
  vi.spyOn(window, "scrollY", "get").mockImplementation(() => top);
  vi.spyOn(document.documentElement, "scrollHeight", "get").mockImplementation(() => height);
  vi.spyOn(window, "scrollTo").mockImplementation((...args: Array<unknown>) => {
    const [options] = args;
    if (options && typeof options === "object" && "top" in options) {
      top = Number(options.top);
    }
  });
});
afterEach(() => {
  stop();
  vi.restoreAllMocks();
});

const move = (state: unknown) => window.dispatchEvent(new PopStateEvent("popstate", { state }));
const paint = (count: number) => {
  for (let index = 0; index < count; index++) {
    frames.splice(0).forEach((run) => run());
  }
};

it("returns to the old place once the page is tall enough again", () => {
  stop = watchScroll(window);
  top = 850;
  move(null);
  expect(isReturning()).toBe(false);
  top = 0;
  height = 900;
  move({ depth: 0 });
  expect(isReturning()).toBe(true);
  paint(5);
  expect(top).toBe(0);
  height = 3000;
  paint(40);
  expect(top).toBe(850);
  expect(isReturning()).toBe(false);
});

it("lets go as soon as the reader scrolls", () => {
  stop = watchScroll(window);
  top = 850;
  move(null);
  top = 0;
  move({ depth: 0 });
  window.dispatchEvent(new Event("wheel"));
  paint(5);
  expect(top).toBe(0);
  expect(isReturning()).toBe(false);
});

it("keeps the place across a reload, but not on a fresh visit", () => {
  stop = watchScroll(window);
  top = 640;
  window.dispatchEvent(new Event("pagehide"));
  stop();
  top = 0;
  stop = watchScroll(window);
  paint(40);
  expect(top).toBe(640);
  stop();
  top = 0;
  history.replaceState(null, "");
  stop = watchScroll(window);
  paint(40);
  expect(top).toBe(0);
});
