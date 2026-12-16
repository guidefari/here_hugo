import { boardEvent, observeBoard } from "@here/telemetry/board";
import { topics } from "./board";
import type { boardImages } from "./images";
import { Schema } from "effect";

export function details(
  dialog: HTMLDialogElement,
  images: ReturnType<typeof boardImages>,
  signal: AbortSignal,
) {
  const isElement = Schema.is(Schema.instanceOf(Element));
  const image = dialog.querySelector<HTMLImageElement>(".details img");
  const video = dialog.querySelector("video");
  const title = dialog.querySelector<HTMLElement>("article h3");
  const note = dialog.querySelector("article p");
  const source = dialog.querySelector<HTMLAnchorElement>(".source");
  const original = dialog.querySelector<HTMLAnchorElement>(".original");
  const heading = dialog.querySelector("h2");
  const brief = dialog.querySelector(".brief");
  const status = dialog.querySelector("[role=status]");
  const swatches = dialog.querySelector<HTMLElement>(".swatches");
  const strip = Array.from(dialog.querySelectorAll<HTMLButtonElement>(".strip button"));
  const notes = dialog.querySelectorAll<HTMLElement>(".build-notes section");
  let topicIndex = 0;
  let current = 0;
  let pending: ReturnType<typeof observeBoard> | undefined;

  video?.addEventListener(
    "play",
    () => {
      pending ??= observeBoard("video");
    },
    { signal },
  );
  video?.addEventListener(
    "playing",
    () => {
      pending?.();
      pending = undefined;
    },
    { signal },
  );
  video?.addEventListener(
    "error",
    () => {
      if (pending) {
        pending("failed");
      } else {
        boardEvent("video", "failed");
      }
      pending = undefined;
    },
    { signal },
  );
  const unload = () => {
    if (!video?.hasAttribute("src")) {
      return;
    }
    pending?.("cancelled");
    pending = undefined;
    video.pause();
    video.removeAttribute("src");
    video.removeAttribute("poster");
    video.load();
  };
  const clear = () => {
    dialog.querySelectorAll("img").forEach(images.release);
    unload();
  };
  signal.addEventListener("abort", clear, { once: true });
  dialog.addEventListener(
    "close",
    () => {
      if (!dialog.open) {
        clear();
      }
    },
    { signal },
  );

  const render = () => {
    const topic = topics[topicIndex];
    if (!topic || !image || !video || !title || !note || !source || !original || !status) {
      return;
    }
    const { photos } = topic;
    const photo = photos[current];
    dialog.querySelectorAll(".reader, .context").forEach((panel) => {
      panel.scrollTop = 0;
    });
    unload();
    boardEvent("detail");
    if (!photo) {
      return clear();
    }
    status.textContent = `${current + 1} / ${photos.length}`;
    title.hidden = !photo.title;
    title.textContent = photo.title ?? "";
    note.textContent = photo.note ?? "";
    if (photo.source) {
      source.href = photo.source;
    } else {
      source.removeAttribute("href");
    }
    source.textContent = photo.credit ? `${photo.credit} ↗` : "";
    original.hidden = !photo.original;
    if (photo.original) {
      original.href = photo.original;
    } else {
      original.removeAttribute("href");
    }
    image.hidden = Boolean(photo.video);
    video.hidden = !photo.video;
    if (photo.video) {
      images.release(image);
      video.setAttribute("aria-label", photo.alt);
      video.poster = photo.src;
      video.src = photo.video;
    } else {
      image.alt = photo.alt;
      images.show(image, photo, true);
    }
    const start = Math.max(0, Math.min(current - 3, photos.length - strip.length));
    strip.forEach((button, i) => {
      const index = start + i;
      const item = photos[index];
      const thumb = button.querySelector("img");
      if (!thumb) {
        return;
      }
      button.hidden = !item;
      if (!item) {
        return images.release(thumb);
      }
      button.dataset.index = String(index);
      button.classList.toggle("clip", Boolean(item.video));
      button.setAttribute("aria-label", `${index + 1}. ${item.alt}`);
      button.setAttribute("aria-current", String(index === current));
      images.show(thumb, item, false);
    });
  };
  const step = (delta: number) => {
    const size = topics[topicIndex]?.photos.length;
    if (!size || size < 2) {
      return;
    }
    current = (current + delta + size) % size;
    render();
  };
  window.addEventListener(
    "keydown",
    (e) => {
      if (
        !dialog.open ||
        dialog.classList.contains("static-topic") ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.isComposing
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      const next = ["arrowright", "arrowdown", "j", "l"].includes(key);
      const previous = ["arrowleft", "arrowup", "k", "h"].includes(key);
      if (!next && !previous) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      step(next ? 1 : -1);
    },
    { capture: true, signal },
  );
  dialog.addEventListener(
    "click",
    (e) => {
      if (!isElement(e.target)) {
        return;
      }
      const button = e.target.closest("button");
      const action = button?.dataset.action;
      if (action === "jump" && button) {
        current = Number(button.dataset.index);
        render();
      }
      if (action === "close" || e.target === dialog) {
        dialog.close();
      }
      if (action === "next") {
        step(1);
      }
      if (action === "prev") {
        step(-1);
      }
    },
    { signal },
  );
  return (index: number, position = 0) => {
    const topic = topics[index];
    if (!topic || !heading || !brief) {
      return;
    }
    topicIndex = index;
    current = position;
    heading.textContent = topic.name;
    brief.textContent = topic.brief;
    dialog.classList.toggle("notes-only", !topic.photos.length);
    dialog.classList.toggle("photos-only", topic.id === "current");
    dialog.classList.toggle("static-topic", topic.photos.length < 2);
    if (swatches) {
      swatches.hidden = topic.id !== "seats";
    }
    notes.forEach((section, i) => {
      const entry = topic.notes[i];
      const label = section.querySelector("h3");
      const text = section.querySelector("p");
      section.hidden = !entry;
      if (!entry || !label || !text) {
        return;
      }
      label.textContent = entry[0];
      text.textContent = entry[1];
    });
    render();
    dialog.showModal();
  };
}
