import { boardEvent, observeBoard } from "@here/telemetry/board";
import { topics } from "./board";
import type { boardImages } from "./images";

export function details(dialog: HTMLDialogElement, images: ReturnType<typeof boardImages>, signal: AbortSignal) {
  const articles = Array.from(dialog.querySelectorAll("article"));
  const strip = Array.from(dialog.querySelectorAll<HTMLButtonElement>(".strip button"));
  const pending = new Map<HTMLVideoElement, ReturnType<typeof observeBoard>>();
  dialog.querySelectorAll("video").forEach(video => {
    video.addEventListener("play", () => {
      if (!pending.has(video)) pending.set(video, observeBoard("video"));
    }, { signal });
    video.addEventListener("playing", () => {
      pending.get(video)?.();
      pending.delete(video);
    }, { signal });
    video.addEventListener("error", () => {
      const finish = pending.get(video);
      if (finish) finish("failed");
      else boardEvent("video", "failed");
      pending.delete(video);
    }, { signal });
  });
  const unload = (video: HTMLVideoElement) => {
    if (!video.hasAttribute("src")) return;
    pending.get(video)?.("cancelled");
    pending.delete(video);
    video.pause();
    video.removeAttribute("src");
    video.removeAttribute("poster");
    video.load();
  };
  const clear = () => {
    dialog.querySelectorAll("img").forEach(images.release);
    dialog.querySelectorAll("video").forEach(unload);
  };
  signal.addEventListener("abort", clear, { once: true });
  let topicIndex = 0;
  let first = 0;
  let compare = false;
  const render = () => {
    const topic = topics[topicIndex];
    const heading = dialog.querySelector("h2");
    const brief = dialog.querySelector(".brief");
    const status = dialog.querySelector("[role=status]");
    const toggle = dialog.querySelector<HTMLButtonElement>("[data-action=toggle]");
    const swatches = dialog.querySelector<HTMLElement>(".swatches");
    if (!topic || !heading || !brief || !status || !toggle) return;
    const { photos } = topic;
    heading.textContent = topic.question;
    brief.textContent = topic.brief;
    if (swatches) swatches.hidden = topic.name !== "Cabin";
    toggle.textContent = compare ? "Single view" : "Compare";
    toggle.hidden = photos.length < 2;
    dialog.classList.toggle("pair", compare);
    const shown = compare ? `${first + 1} + ${(first + 1) % photos.length + 1}` : String(first + 1);
    status.textContent = `${shown} / ${photos.length}`;
    articles.forEach((article, slot) => {
      const photo = photos[(first + slot) % photos.length];
      const image = article.querySelector("img");
      const title = article.querySelector("h3");
      const note = article.querySelector("p");
      const video = article.querySelector("video");
      const link = article.querySelector<HTMLAnchorElement>(".source");
      const original = article.querySelector<HTMLAnchorElement>(".original");
      if (!image || !title || !note || !link || !video || !original) return;
      article.hidden = slot > 0 && !compare;
      if (article.hidden || video.src !== photo?.video) unload(video);
      if (!photo || article.hidden) return images.release(image);
      title.textContent = photo.title;
      note.textContent = photo.note;
      image.alt = photo.alt;
      link.href = photo.source;
      link.textContent = `${photo.credit} ↗`;
      original.hidden = !photo.original;
      if (photo.original) original.href = photo.original;
      else original.removeAttribute("href");
      image.hidden = Boolean(photo.video);
      video.hidden = !photo.video;
      if (photo.video) {
        images.release(image);
        video.setAttribute("aria-label", photo.title);
        if (video.src !== photo.video) {
          video.poster = photo.src;
          video.src = photo.video;
        }
      } else images.show(image, photo, true);
    });
    const start = Math.max(0, Math.min(first - 3, photos.length - strip.length));
    strip.forEach((button, i) => {
      const index = start + i;
      const photo = photos[index];
      const image = button.querySelector("img");
      if (!image) return;
      button.hidden = !photo;
      if (!photo) return images.release(image);
      button.dataset.index = String(index);
      button.classList.toggle("clip", Boolean(photo.video));
      button.setAttribute("aria-label", `${index + 1}. ${photo.title}`);
      button.setAttribute("aria-current", String(index === first));
      images.show(image, photo, false);
    });
    boardEvent(compare ? "compare" : "detail");
    dialog.scrollTop = 0;
  };
  const step = (delta: number) => {
    const size = topics[topicIndex]?.photos.length;
    if (!size) return;
    first = (first + delta + size) % size;
    render();
  };
  dialog.addEventListener("keydown", e => {
    if (e.target instanceof HTMLVideoElement) return;
    if (e.key === "ArrowRight") step(1);
    if (e.key === "ArrowLeft") step(-1);
  }, { signal });
  dialog.addEventListener("click", e => {
    if (!(e.target instanceof Element)) return;
    const button = e.target.closest("button");
    const action = button?.dataset.action;
    if (action === "jump" && button) {
      first = Number(button.dataset.index);
      render();
    }
    if (action === "close" || e.target === dialog) dialog.close();
    if (action === "next") step(1);
    if (action === "prev") step(-1);
    if (action === "toggle") {
      compare = !compare;
      render();
    }
  }, { signal });
  dialog.addEventListener("close", () => {
    if (!dialog.open) clear();
  }, { signal });
  return (topic: number, index?: number) => {
    topicIndex = topic;
    first = index ?? 0;
    compare = index === undefined;
    render();
    dialog.showModal();
  };
}
