import type { Command, Reply } from "./commands";

export function find(id: string) {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing #${id}`);
  }
  return element;
}

export const show = (id: string, visible: boolean) => {
  find(id).hidden = !visible;
};

export const clock = (ms: number) => {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

export const send = (command: Command["command"]): Promise<Reply | null> =>
  chrome.runtime.sendMessage({ command });

export function paintTrack(listen: NonNullable<Reply["view"]["listen"]>) {
  find("title").textContent = listen.title ?? "Finding this track…";
  find("artist").textContent = listen.artist ?? "";
  const cover = find("cover");
  if (cover.dataset["source"] !== (listen.cover ?? "")) {
    cover.dataset["source"] = listen.cover ?? "";
    cover.replaceChildren((listen.title ?? "").slice(0, 1));
    if (listen.cover) {
      const image = new Image(72, 72);
      image.alt = "";
      image.addEventListener("load", () => cover.replaceChildren(image));
      image.src = listen.cover;
    }
  }
}

export function keepFresh(paint: (reply: Reply) => void) {
  const refresh = async () => {
    const reply = await send("view");
    if (reply) {
      paint(reply);
    }
  };
  void refresh();
  setInterval(() => void refresh(), 1000);
}
