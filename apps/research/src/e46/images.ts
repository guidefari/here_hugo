import { boardEvent, boardFootprint, observeBoard } from "@here/telemetry/board";
import { topics } from "./board";
import { Schema } from "effect";

type Photo = (typeof topics)[number]["photos"][number];

export function boardImages(root: HTMLElement, signal: AbortSignal) {
  const isImage = Schema.is(Schema.instanceOf(HTMLImageElement));
  const visible = new Set<HTMLImageElement>();
  const sources = new Map<HTMLImageElement, Photo>();
  const upgrades = new Map<HTMLImageElement, HTMLImageElement>();
  const active = new Map<HTMLImageElement, { photo: Photo; full: boolean; cancel: () => void }>();
  let sampleTimer: number | undefined;
  let zoomTimer: number | undefined;
  let zoom = 1;
  const sample = () => {
    let pixels = 0;
    for (const image of active.keys()) {
      pixels += image.naturalWidth * image.naturalHeight;
    }
    for (const image of upgrades.values()) {
      pixels += image.naturalWidth * image.naturalHeight;
    }
    boardFootprint(active.size, pixels);
    if (import.meta.env.DEV) {
      root.dataset.images = String(active.size);
      root.dataset.pixels = String(pixels);
    }
  };
  const scheduleSample = () => {
    window.clearTimeout(sampleTimer);
    sampleTimer = window.setTimeout(sample, 300);
  };
  const release = (image: HTMLImageElement) => {
    const entry = active.get(image);
    if (!entry) {
      return;
    }
    entry.cancel();
    active.delete(image);
    image.removeAttribute("src");
    delete image.dataset.quality;
    boardEvent("release");
    scheduleSample();
  };
  const show = (image: HTMLImageElement, photo: Photo, full: boolean) => {
    const previous = active.get(image);
    if (previous?.photo === photo && previous.full === full) {
      return;
    }
    if (previous?.photo !== photo) {
      release(image);
    } else {
      previous.cancel();
    }
    const preview = photo.preview ?? `/e46/${photo.id}.webp`;
    let finish: ReturnType<typeof observeBoard> | undefined;
    const cancel = () => {
      const layer = upgrades.get(image);
      if (layer) {
        upgrades.delete(image);
        layer.remove();
        layer.removeAttribute("src");
        image.dataset.quality = "preview";
        scheduleSample();
      }
      image.onload = null;
      image.onerror = null;
      finish?.("cancelled");
    };
    active.set(image, { photo, full, cancel });
    const upgrade = async () => {
      finish = observeBoard("full");
      const layer = new Image();
      layer.alt = "";
      layer.className = "upgrade";
      upgrades.set(image, layer);
      layer.src = photo.src;
      try {
        await layer.decode();
      } catch {
        if (upgrades.get(image) !== layer) {
          return;
        }
        upgrades.delete(image);
        finish("failed");
        return;
      }
      if (upgrades.get(image) !== layer) {
        return;
      }
      image.after(layer);
      image.dataset.quality = "full";
      finish("success");
      scheduleSample();
    };
    const load = (quality: "preview" | "full") => {
      finish = observeBoard(quality);
      image.onload = () => {
        image.dataset.quality = quality;
        finish?.("success");
        scheduleSample();
        if (full && quality === "preview") {
          void upgrade();
        }
      };
      image.onerror = () => {
        finish?.("failed");
        if (quality === "preview" && full) {
          return load("full");
        }
        if (quality === "full") {
          image.onload = scheduleSample;
          image.onerror = null;
          image.src = preview;
        }
        scheduleSample();
      };
      image.src = quality === "full" ? photo.src : preview;
    };
    if (image.dataset.quality !== "preview") {
      load("preview");
    } else if (full) {
      void upgrade();
    }
  };
  const refresh = () => {
    let remaining = 4;
    for (const image of visible) {
      const photo = sources.get(image);
      if (!photo) {
        continue;
      }
      const full = zoom > 0.95 && remaining > 0;
      if (full) {
        remaining--;
      }
      show(image, photo, full);
    }
  };
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!isImage(entry.target) || signal.aborted) {
          continue;
        }
        if (entry.isIntersecting) {
          visible.add(entry.target);
        } else {
          visible.delete(entry.target);
          release(entry.target);
        }
      }
      refresh();
    },
    { root, rootMargin: "-55px 0px -60px" },
  );
  root.querySelectorAll<HTMLImageElement>(".print img").forEach((image) => {
    const topic = Number(image.closest<HTMLElement>(".cluster")?.dataset.topic);
    const photo = topics[topic]?.photos[Number(image.parentElement?.dataset.index)];
    if (!photo) {
      return;
    }
    sources.set(image, photo);
    observer.observe(image);
  });
  signal.addEventListener(
    "abort",
    () => {
      observer.disconnect();
      visible.clear();
      sources.clear();
      for (const image of active.keys()) {
        release(image);
      }
      window.clearTimeout(sampleTimer);
      window.clearTimeout(zoomTimer);
      sample();
    },
    { once: true },
  );
  return {
    show,
    release,
    setZoom(value: number) {
      if (zoom === value) {
        return;
      }
      zoom = value;
      window.clearTimeout(zoomTimer);
      zoomTimer = window.setTimeout(refresh, 150);
    },
  };
}
