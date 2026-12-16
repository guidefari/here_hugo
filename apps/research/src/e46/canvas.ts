import { Effect, Schema, Stream } from "effect";
import { Mount } from "effect/ui";
import { boardEvent, observeBoard } from "@here/telemetry/board";
import { boardImages } from "./images";
import { details } from "./details";
import { observeMotion } from "./motion";
import { topics } from "./board";

export const Canvas = Mount.makeStream("E46Canvas", {}, (root: HTMLElement) =>
  Stream.callback<never>(
    Effect.fnUntraced(function* () {
      const controller = new AbortController();
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          controller.abort();
          boardEvent("unmount");
        }),
      );
      attach(root, controller.signal);
    }),
  ),
);

function attach(root: HTMLElement, signal: AbortSignal) {
  const isElement = Schema.is(Schema.instanceOf(Element));
  const isTopicEvent = Schema.is(Schema.instanceOf(CustomEvent));
  const wall = root.querySelector<HTMLElement>(".wall");
  const percent = root.querySelector("button[data-action=actual]");
  const dialog = root.querySelector("dialog");
  if (!wall || !percent || !dialog) {
    return;
  }
  const mounted = observeBoard("mount");
  const images = boardImages(root, signal);
  const openDetail = details(dialog, images, signal);
  const papers = Array.from(wall.querySelectorAll<HTMLElement>(".paper, .topic-heading"));
  const tabs = root.querySelectorAll<HTMLButtonElement>("[data-focus]");
  let x = 0;
  let y = 0;
  let zoom = 1;
  let layer = 0;
  const motion = observeMotion(signal);

  const draw = () => {
    wall.style.transform = `translate(${x}px,${y}px) scale(${zoom})`;
    root.style.backgroundPosition = `${x}px ${y}px`;
    const grid = 24 * zoom * 2 ** Math.round(-Math.log2(zoom));
    root.style.backgroundSize = `${grid}px ${grid}px`;
    percent.textContent = `${Math.round(zoom * 100)}%`;
    images.setZoom(zoom);
  };
  const scale = (value: number, cx = root.clientWidth / 2, cy = root.clientHeight / 2) => {
    const next = Math.min(5, Math.max(0.05, value));
    x = cx - ((cx - x) * next) / zoom;
    y = cy - ((cy - y) * next) / zoom;
    zoom = next;
    draw();
  };
  type Focus = { chapter: string; section?: string };
  const start = { chapter: "0", section: "0" };
  let focus: Focus | undefined;
  const frame = (target?: Focus) => {
    const boxes = papers
      .filter((p) => {
        const cluster = p.closest<HTMLElement>(".cluster");
        if (target?.section !== undefined) {
          return cluster?.dataset.topic === target.section;
        }
        return !target || cluster?.dataset.chapter === target.chapter;
      })
      .map((p) => p.getBoundingClientRect());
    if (!boxes.length) {
      return;
    }
    focus = target;
    tabs.forEach((tab) =>
      tab.setAttribute("aria-pressed", String(tab.dataset.focus === target?.chapter)),
    );
    const left = (Math.min(...boxes.map((b) => b.left)) - x) / zoom;
    const right = (Math.max(...boxes.map((b) => b.right)) - x) / zoom;
    const top = (Math.min(...boxes.map((b) => b.top)) - y) / zoom;
    const bottom = (Math.max(...boxes.map((b) => b.bottom)) - y) / zoom;
    const w = root.clientWidth;
    const h = root.clientHeight;
    const compact = w <= 600 && target !== undefined;
    zoom = compact
      ? (w - 40) / (right - left)
      : Math.max(0.025, Math.min((w - 40) / (right - left), (h - 195) / (bottom - top)));
    x = w / 2 - ((left + right) / 2) * zoom;
    y = compact ? 128 - top * zoom : h / 2 - ((top + bottom) / 2) * zoom;
    draw();
  };
  const reset = () => {
    for (const paper of papers) {
      paper.style.translate = "";
      paper.style.zIndex = "";
    }
    frame(start);
  };
  frame(start);
  root.addEventListener(
    "e46-topic",
    (e) => {
      if (!isTopicEvent(e)) {
        return;
      }
      const index = topics.findIndex((topic) => topic.id === e.detail);
      if (index < 0) {
        return;
      }
      frame({ chapter: String(topics[index]?.chapter), section: String(index) });
      openDetail(index);
    },
    { signal },
  );
  mounted();
  window.addEventListener("resize", () => frame(focus), { signal });

  const points = new Map<number, PointerEvent>();
  let target: HTMLElement | null = null;
  let moved = false;
  let space = false;
  let startX = 0;
  let startY = 0;
  const gesture = () => {
    const [a, b = a] = points.values();
    if (!a || !b) {
      return;
    }
    return {
      cx: (a.clientX + b.clientX) / 2,
      cy: (a.clientY + b.clientY) / 2,
      distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
    };
  };
  root.addEventListener(
    "pointerdown",
    (e) => {
      if (
        dialog.open ||
        !isElement(e.target) ||
        e.target.closest("nav,header,.topic-heading") ||
        e.button > 1
      ) {
        return;
      }
      points.set(e.pointerId, e);
      if (points.size === 1) {
        moved = false;
        startX = e.clientX;
        startY = e.clientY;
        target =
          space || e.button === 1 || e.pointerType === "touch" ? null : e.target.closest(".paper");
      } else {
        moved = true;
        target = null;
      }
      (e.target.closest(".paper") ?? root).setPointerCapture(e.pointerId);
    },
    { signal },
  );
  root.addEventListener(
    "pointermove",
    (e) => {
      if (!points.has(e.pointerId)) {
        return;
      }
      if (!moved && Math.hypot(e.clientX - startX, e.clientY - startY) < 5) {
        return;
      }
      const before = gesture();
      points.set(e.pointerId, e);
      const after = gesture();
      if (!before || !after) {
        return;
      }
      root.classList.add("moving");
      if (!moved && target) {
        target.style.zIndex = String(++layer);
      }
      moved = true;
      const dx = after.cx - before.cx;
      const dy = after.cy - before.cy;
      if (target) {
        motion("move");
        const [tx = "0", ty = "0"] = target.style.translate.split(" ");
        target.style.translate = `${Number.parseFloat(tx || "0") + dx / zoom}px ${Number.parseFloat(ty) + dy / zoom}px`;
        return;
      }
      x += dx;
      y += dy;
      motion(before.distance > 0 ? "zoom" : "pan");
      if (before.distance > 0) {
        scale((zoom * after.distance) / before.distance, after.cx, after.cy);
      } else {
        draw();
      }
    },
    { signal },
  );
  const end = (e: PointerEvent) => {
    points.delete(e.pointerId);
    if (!points.size) {
      root.classList.remove("moving");
    }
  };
  root.addEventListener("pointerup", end, { signal });
  root.addEventListener("pointercancel", end, { signal });
  let safariPinch: number | undefined;
  root.addEventListener(
    "gesturestart",
    (e) => {
      if (dialog.open) {
        return;
      }
      e.preventDefault();
      safariPinch = zoom;
    },
    { passive: false, signal },
  );
  root.addEventListener(
    "gesturechange",
    (e) => {
      if (safariPinch === undefined || !("scale" in e) || typeof e.scale !== "number") {
        return;
      }
      e.preventDefault();
      if (points.size >= 2) {
        return;
      }
      motion("zoom");
      const cx = "clientX" in e && typeof e.clientX === "number" ? e.clientX : undefined;
      const cy = "clientY" in e && typeof e.clientY === "number" ? e.clientY : undefined;
      scale(safariPinch * e.scale, cx, cy);
    },
    { passive: false, signal },
  );
  root.addEventListener(
    "gestureend",
    () => {
      safariPinch = undefined;
    },
    { signal },
  );
  root.addEventListener(
    "wheel",
    (e) => {
      if (dialog.open || (isElement(e.target) && e.target.closest("header"))) {
        return;
      }
      e.preventDefault();
      if (safariPinch !== undefined) {
        return;
      }
      const mode = e.ctrlKey ? "zoom" : "pan";
      motion(mode);
      if (mode === "zoom") {
        scale(zoom * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
        return;
      }
      x -= e.shiftKey ? e.deltaX || e.deltaY : e.deltaX;
      if (!e.shiftKey) {
        y -= e.deltaY;
      }
      draw();
    },
    { passive: false, signal },
  );
  root.addEventListener(
    "click",
    (e) => {
      if (!isElement(e.target) || dialog.contains(e.target)) {
        return;
      }
      const button = e.target.closest("button");
      if (!button) {
        return;
      }
      if (button.dataset.focus !== undefined) {
        const finish = observeBoard("topic");
        frame({ chapter: button.dataset.focus });
        finish();
        return;
      }
      const topic = Number(button.closest<HTMLElement>(".cluster")?.dataset.topic);
      switch (button.dataset.action) {
        case "browse":
          return openDetail(topic);
        case "notes":
          if (!moved || !e.detail) {
            openDetail(topic);
          }
          return;
        case "in":
          motion("zoom");
          return scale(zoom * 1.3);
        case "out":
          motion("zoom");
          return scale(zoom / 1.3);
        case "actual":
          motion("zoom");
          return scale(1);
        case "fit":
          boardEvent("fit");
          return frame();
        case "reset":
          boardEvent("reset");
          return reset();
        default:
          break;
      }
      if (moved && e.detail) {
        return;
      }
      if (button.dataset.index !== undefined) {
        openDetail(topic, Number(button.dataset.index));
      }
    },
    { signal },
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (
        dialog.open ||
        (isElement(e.target) && e.target.closest(".topic-menu")) ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        document.querySelector("dialog[open]")
      ) {
        return;
      }
      switch (e.key) {
        case " ":
          space = true;
          return;
        case "+":
        case "=":
          motion("zoom");
          scale(zoom * 1.3);
          break;
        case "-":
          motion("zoom");
          scale(zoom / 1.3);
          break;
        case "0":
          boardEvent("fit");
          frame();
          break;
        case "ArrowLeft":
          x += 80;
          break;
        case "ArrowRight":
          x -= 80;
          break;
        case "ArrowUp":
          y += 80;
          break;
        case "ArrowDown":
          y -= 80;
          break;
        default:
          return;
      }
      if (e.key.startsWith("Arrow")) {
        motion("pan");
      }
      e.preventDefault();
      draw();
    },
    { signal },
  );
  window.addEventListener(
    "keyup",
    (e) => {
      if (e.key === " ") {
        space = false;
      }
    },
    { signal },
  );
  window.addEventListener(
    "blur",
    () => {
      space = false;
      safariPinch = undefined;
    },
    { signal },
  );
}
