import { boardEvent } from "@here/telemetry/board";
import { topics } from "./board";
import type { boardImages } from "./images";

export function details(dialog: HTMLDialogElement, images: ReturnType<typeof boardImages>, signal: AbortSignal) {
  const articles = Array.from(dialog.querySelectorAll("article"));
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
    toggle.textContent = compare ? "Single photo" : "Compare";
    toggle.hidden = photos.length < 2;
    dialog.classList.toggle("pair", compare);
    const shown = compare ? `${first + 1} + ${(first + 1) % photos.length + 1}` : String(first + 1);
    status.textContent = `${shown} / ${photos.length}`;
    articles.forEach((article, slot) => {
      const photo = photos[(first + slot) % photos.length];
      const image = article.querySelector("img");
      const title = article.querySelector("h3");
      const note = article.querySelector("p");
      const link = article.querySelector("a");
      if (!image || !title || !note || !link) return;
      article.hidden = slot > 0 && !compare;
      if (!photo || article.hidden) return images.release(image);
      title.textContent = photo.title;
      note.textContent = photo.note;
      image.alt = photo.alt;
      link.href = photo.source;
      link.textContent = `${photo.credit} ↗`;
      images.show(image, photo, true);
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
    if (e.key === "ArrowRight") step(1);
    if (e.key === "ArrowLeft") step(-1);
  }, { signal });
  dialog.addEventListener("click", e => {
    if (!(e.target instanceof Element)) return;
    const action = e.target.closest("button")?.dataset.action;
    if (action === "close" || e.target === dialog) dialog.close();
    if (action === "next") step(1);
    if (action === "prev") step(-1);
    if (action === "toggle") {
      compare = !compare;
      render();
    }
  }, { signal });
  dialog.addEventListener("close", () => {
    if (!dialog.open) dialog.querySelectorAll("img").forEach(images.release);
  }, { signal });
  return (topic: number, index?: number) => {
    topicIndex = topic;
    first = index ?? 0;
    compare = index === undefined;
    render();
    dialog.showModal();
  };
}
