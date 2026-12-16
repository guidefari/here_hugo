import { Effect, Stream } from "effect";
import { Mount } from "effect/ui";
import { prints } from "./board";

export const Canvas = Mount.makeStream("E46Canvas", {}, (root: HTMLElement) =>
  Stream.callback<never>(Effect.fnUntraced(function*() {
    const controller = new AbortController();
    yield* Effect.addFinalizer(() => Effect.sync(() => controller.abort()));
    attach(root, controller.signal);
  })),
);

function attach(root: HTMLElement, signal: AbortSignal) {
  const wall = root.querySelector<HTMLElement>(".wall");
  const percent = root.querySelector("button[data-action=actual]");
  const dialog = root.querySelector("dialog");
  if (!wall || !percent || !dialog) return;
  const papers = Array.from(wall.querySelectorAll<HTMLElement>(".paper"));
  let x = 0;
  let y = 0;
  let zoom = 1;
  let layer = 0;

  const draw = () => {
    wall.style.transform = `translate(${x}px,${y}px) scale(${zoom})`;
    root.style.backgroundPosition = `${x}px ${y}px`;
    const grid = 24 * zoom * 2 ** Math.round(-Math.log2(zoom));
    root.style.backgroundSize = `${grid}px ${grid}px`;
    percent.textContent = `${Math.round(zoom * 100)}%`;
  };
  const scale = (value: number, cx = root.clientWidth / 2, cy = root.clientHeight / 2) => {
    const next = Math.min(5, Math.max(.05, value));
    x = cx - (cx - x) * next / zoom;
    y = cy - (cy - y) * next / zoom;
    zoom = next;
    draw();
  };
  const frame = (initial = false) => {
    const boxes = papers.map(p => p.getBoundingClientRect());
    const left = (Math.min(...boxes.map(b => b.left)) - x) / zoom;
    const right = (Math.max(...boxes.map(b => b.right)) - x) / zoom;
    const top = (Math.min(...boxes.map(b => b.top)) - y) / zoom;
    const bottom = (Math.max(...boxes.map(b => b.bottom)) - y) / zoom;
    const w = root.clientWidth;
    const h = root.clientHeight;
    zoom = Math.max(.01, Math.min((w - 36) / (right - left), (h - 155) / (bottom - top)));
    if (initial) zoom = Math.min(w / 745, h / 1060);
    x = w / 2 - (initial ? 820 : (left + right) / 2) * zoom;
    y = h / 2 - (initial ? 555 : (top + bottom) / 2) * zoom;
    draw();
  };
  const reset = () => {
    for (const paper of papers) {
      paper.style.translate = "";
      paper.style.zIndex = "";
    }
    frame(true);
  };
  frame(true);
  window.addEventListener("resize", () => frame(true), { signal });

  const points = new Map<number, PointerEvent>();
  let target: HTMLElement | null = null;
  let moved = false;
  let space = false;
  let startX = 0;
  let startY = 0;
  const gesture = () => {
    const [a, b = a] = points.values();
    if (!a || !b) return;
    return {
      cx: (a.clientX + b.clientX) / 2, cy: (a.clientY + b.clientY) / 2,
      distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
    };
  };
  root.addEventListener("pointerdown", e => {
    if (dialog.open || !(e.target instanceof Element) || e.target.closest("nav") || e.button > 1) return;
    points.set(e.pointerId, e);
    if (points.size === 1) {
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      target = space || e.button === 1 || e.pointerType === "touch" ? null : e.target.closest(".paper");
    } else {
      moved = true;
      target = null;
    }
    (e.target.closest(".paper") ?? root).setPointerCapture(e.pointerId);
  }, { signal });
  root.addEventListener("pointermove", e => {
    if (!points.has(e.pointerId)) return;
    if (!moved && Math.hypot(e.clientX - startX, e.clientY - startY) < 5) return;
    const before = gesture();
    points.set(e.pointerId, e);
    const after = gesture();
    if (!before || !after) return;
    root.classList.add("moving");
    if (!moved && target) target.style.zIndex = String(++layer);
    moved = true;
    const dx = after.cx - before.cx;
    const dy = after.cy - before.cy;
    if (target) {
      const [tx = "0", ty = "0"] = target.style.translate.split(" ");
      target.style.translate = `${parseFloat(tx || "0") + dx / zoom}px ${parseFloat(ty) + dy / zoom}px`;
      return;
    }
    x += dx;
    y += dy;
    if (before.distance > 0) scale(zoom * after.distance / before.distance, after.cx, after.cy);
    else draw();
  }, { signal });
  const end = (e: PointerEvent) => {
    points.delete(e.pointerId);
    if (!points.size) root.classList.remove("moving");
  };
  root.addEventListener("pointerup", end, { signal });
  root.addEventListener("pointercancel", end, { signal });
  let safariPinch: number | undefined;
  root.addEventListener("gesturestart", e => {
    if (dialog.open) return;
    e.preventDefault();
    safariPinch = zoom;
  }, { passive: false, signal });
  root.addEventListener("gesturechange", e => {
    if (safariPinch === undefined || !("scale" in e) || typeof e.scale !== "number") return;
    e.preventDefault();
    if (points.size >= 2) return;
    const cx = "clientX" in e && typeof e.clientX === "number" ? e.clientX : undefined;
    const cy = "clientY" in e && typeof e.clientY === "number" ? e.clientY : undefined;
    scale(safariPinch * e.scale, cx, cy);
  }, { passive: false, signal });
  root.addEventListener("gestureend", () => { safariPinch = undefined; }, { signal });
  root.addEventListener("wheel", e => {
    if (dialog.open) return;
    e.preventDefault();
    if (safariPinch !== undefined) return;
    const mode = e.ctrlKey ? "zoom" : "pan";
    if (mode === "zoom") {
      scale(zoom * Math.exp(-e.deltaY * .01), e.clientX, e.clientY);
      return;
    }
    x -= e.shiftKey ? e.deltaX || e.deltaY : e.deltaX;
    if (!e.shiftKey) y -= e.deltaY;
    draw();
  }, { passive: false, signal });
  root.addEventListener("click", e => {
    if (e.target === dialog) dialog.close();
    if (!(e.target instanceof Element)) return;
    const button = e.target.closest("button");
    if (!button) return;
    switch (button.dataset.action) {
      case "close": return dialog.close();
      case "in": return scale(zoom * 1.3);
      case "out": return scale(zoom / 1.3);
      case "actual": return scale(1);
      case "fit": return frame();
      case "reset": return reset();
    }
    if (moved && e.detail) return;
    const print = prints[Number(button.dataset.index)];
    const image = dialog.querySelector("img");
    const heading = dialog.querySelector("h2");
    const note = dialog.querySelector("p");
    const link = dialog.querySelector("a");
    if (!print || !image || !heading || !note || !link) return;
    image.src = print.src;
    image.alt = print.alt;
    heading.textContent = print.title;
    note.textContent = print.note;
    link.href = print.source;
    link.textContent = `${print.credit} ↗`;
    dialog.showModal();
  }, { signal });
  window.addEventListener("keydown", e => {
    if (dialog.open || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
    switch (e.key) {
      case " ": space = true; return;
      case "+": case "=": scale(zoom * 1.3); break;
      case "-": scale(zoom / 1.3); break;
      case "0": frame(); break;
      case "ArrowLeft": x += 80; break;
      case "ArrowRight": x -= 80; break;
      case "ArrowUp": y += 80; break;
      case "ArrowDown": y -= 80; break;
      default: return;
    }
    e.preventDefault();
    draw();
  }, { signal });
  window.addEventListener("keyup", e => { if (e.key === " ") space = false; }, { signal });
  window.addEventListener("blur", () => {
    space = false;
    safariPinch = undefined;
  }, { signal });
}
