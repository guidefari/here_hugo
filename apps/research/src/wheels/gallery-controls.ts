import type { HtmlBuilder } from "../ui-types";
import { ClickedWheelPhoto, ClickedWheelView } from "../app";
import type { Message } from "../app";
import { mediaOf } from "./catalogue";
import type { Media, MediaKind, Wheel } from "./catalogue";

export function imageViewSwitch(wheel: Wheel, selected: string, h: HtmlBuilder<Message>) {
  const option = (kind: MediaKind, label: string) => {
    const photos = mediaOf(wheel, kind);
    const preview = photos[0];
    return h.button.attr("type", "button").class("view-option")
      .attr("aria-label", `${label}, ${photos.length} ${photos.length === 1 ? "photograph" : "photographs"}`)
      .attr("aria-pressed", selected === kind ? "true" : "false")
      .disabled(photos.length === 0).on("click", ClickedWheelView({ view: kind })).children(
        preview ? h.img.attr("src", preview.src).attr("alt", "").attr("width", "48").attr("height", "40").attr("decoding", "async")
          : h.span.class("view-preview-empty").attr("aria-hidden", "true").children("−"),
        h.span.class("view-option-label").children(
          h.span.children(label),
          h.span.class("view-count").children(photos.length === 0 ? "No photos yet" : `${photos.length} ${photos.length === 1 ? "photo" : "photos"}`),
        ),
      );
  };
  return h.div.class("view-switch").attr("role", "group").attr("aria-label", "Image view").children(
    option("Closeup", "Closeup"), option("OnCar", "On car"),
  );
}

export function photoNavigation(photos: ReadonlyArray<Media>, index: number, h: HtmlBuilder<Message>) {
  if (photos.length === 0) { return null; }
  const start = Math.max(0, Math.min(index - 2, photos.length - 5));
  return h.div.class("photo-navigation").children(
    h.p.class("photo-position").attr("role", "status").children(`${index + 1} / ${photos.length}`),
    photos.length > 1 ? h.div.class("photo-picker").attr("role", "group").attr("aria-label", "Photographs").children(
      h.button.attr("type", "button").class("photo-step").attr("aria-label", "Previous photograph")
        .on("click", ClickedWheelPhoto({ index: (index - 1 + photos.length) % photos.length })).children("‹"),
      h.div.class("photo-previews").children(photos.slice(start, start + 5).map((media, offset) =>
        h.button.key(media.src).attr("type", "button").class("photo-preview")
          .attr("aria-label", `View photograph ${start + offset + 1}`)
          .attr("aria-pressed", index === start + offset ? "true" : "false")
          .on("click", ClickedWheelPhoto({ index: start + offset })).children(
            h.img.attr("src", media.src).attr("alt", "").attr("width", "52").attr("height", "40").attr("decoding", "async"),
          ))),
      h.button.attr("type", "button").class("photo-step").attr("aria-label", "Next photograph")
        .on("click", ClickedWheelPhoto({ index: (index + 1) % photos.length })).children("›"),
    ) : null,
    photos.length > 1 ? h.p.class("stage-keys").children("← → photos") : null,
  );
}
