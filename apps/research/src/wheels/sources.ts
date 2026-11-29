import { Array, Option } from "effect";
import type { HtmlBuilder } from "../ui-types";
import { ToggledSources } from "../app";
import type { Message } from "../app";
import { chartSheet } from "./catalogue";
import type { Media, Wheel } from "./catalogue";
import { sourcesPanelId } from "./stage";

const external = (href: string, label: string, h: HtmlBuilder<Message>) =>
  h.a.attr("href", href).attr("target", "_blank").attr("rel", "noopener noreferrer").children(label);

export function sourcesPanel(selected: Option.Option<Wheel>, open: boolean, h: HtmlBuilder<Message>) {
  return h.div.attr("id", sourcesPanelId).popover("auto", open).class("sources-panel")
    .attr("role", "dialog").attr("aria-labelledby", "sources-title")
    .on("toggle", ({ open }) => ToggledSources({ open })).children(
      h.header.class("sources-header").children(
        h.h2.attr("id", "sources-title").children("Sources and notes"),
        h.button.attr("type", "button").class("atlas-button").attr("popovertarget", sourcesPanelId)
          .attr("popovertargetaction", "hide").children("Close"),
      ),
      Option.match(selected, { onNone: () => null, onSome: (wheel) => wheelSources(wheel, h) }),
      methodNotes(h),
    );
}

function wheelSources(wheel: Wheel, h: HtmlBuilder<Message>) {
  return h.section.attr("aria-labelledby", "sources-wheel").children(
    h.h3.attr("id", "sources-wheel").children(`${wheel.label}: ${wheel.name}`),
    h.p.children(wheel.reference, ". ", wheel.description),
    Option.match(wheel.note, {
      onNone: () => null,
      onSome: (note) => h.p.class("sources-note").children(note.text, " ", external(note.source, "Identification evidence ↗", h)),
    }),
    h.p.children(external(wheel.source, "Style catalogue page ↗", h)),
    Array.match(wheel.media, {
      onEmpty: () => h.p.children("No photograph has been verified for this position."),
      onNonEmpty: (media) => h.ol.class("sources-media").children(media.map((entry) =>
        h.li.key(entry.src).children(mediaRecord(entry, h)))),
    }),
  );
}

function mediaRecord(media: Media, h: HtmlBuilder<Message>) {
  const served = media.width === media.originalWidth && media.height === media.originalHeight
    ? `${media.width} × ${media.height}`
    : `${media.width} × ${media.height} served from ${media.originalWidth} × ${media.originalHeight}`;
  return h.div.children(
    h.p.class("sources-media-title").children(media.kind === "OnCar" ? "On car: " : "Closeup: ", media.subject),
    h.p.children(`${served}. ${media.processing}. ${media.match}. ${media.credit}. ${media.licence}.`),
    h.p.children(external(media.sourcePage, "Source page ↗", h), " · ", external(media.original, "Original file ↗", h)),
  );
}

function methodNotes(h: HtmlBuilder<Message>) {
  return h.section.attr("aria-labelledby", "sources-method").children(
    h.h3.attr("id", "sources-method").children("How to read this atlas"),
    h.p.children(
      "The chart is the ", external(chartSheet.original, `original ${chartSheet.width} × ${chartSheet.height} sheet ↗`, h),
      ", shared by ", external(chartSheet.post, "@detta1z ↗", h),
      ". Its BMW catalogue attribution comes from the poster; the edition is unverified. Chart tiles are exact crops at that resolution.",
    ),
    h.p.children("Photographs are matched by eye against the chart crop: spoke count, geometry and visible construction. That establishes a design family, not factory fitment, OEM authenticity, finish or exact size. Cars are examples, not compatibility advice."),
    h.p.children("Nothing here was generated or upscaled by this project; large originals are only downscaled. Hosted product photographs were checked by eye, which cannot rule out retouching by their hosts. Unnumbered positions show candidates only where parts-catalogue evidence supports them."),
    h.p.children("Attribution is not a reuse licence. Unless a licence is stated for a photograph, no permission grant has been established by this research."),
  );
}
