import { Array, Match, Option } from "effect";
import { Html } from "@effect/ui/html";
import type { HtmlBuilder } from "../ui-types";
import { PressedWheelKey, PressedWheelPhotoKey } from "../app";
import type { Message, WheelView } from "../app";
import { catalogue, featuredPost, featuredQuote, featuredWheel, mediaOf, wheelHref } from "./catalogue";
import type { Media, Wheel } from "./catalogue";
import { imageViewSwitch, photoNavigation } from "./gallery-controls";

export const sourcesPanelId = "atlas-sources";
type ResolvedView = Exclude<WheelView, "Auto"> | "Chart";

export function resolveView(wheel: Wheel, requested: WheelView): ResolvedView {
  const available = (view: Exclude<WheelView, "Auto">) =>
    Array.isReadonlyArrayNonEmpty(mediaOf(wheel, view));
  if (requested !== "Auto" && available(requested)) { return requested; }
  return Option.getOrElse(
    Array.findFirst(["Closeup", "OnCar"] satisfies ReadonlyArray<Exclude<WheelView, "Auto">>, available),
    () => "Chart",
  );
}

export function overviewStage(h: HtmlBuilder<Message>) {
  const hero = featuredWheel.media[0];
  return h.main.attr("id", "main-content").ref(Html.ref("main-content", "main")).class("atlas-stage is-overview").attr("tabindex", "-1").children(
    hero ? h.img.class("overview-hero").attr("src", hero.src).attr("alt", hero.subject)
      .attr("width", String(hero.width)).attr("height", String(hero.height)).attr("fetchpriority", "high") : null,
    h.div.class("overview-copy").children(
      h.p.class("atlas-kicker").children("Visual study / BMW wheels"),
      h.h1.attr("id", "atlas-title").ref(Html.ref("atlas-title", "h1")).attr("tabindex", "-1").children("All stylings at a glance."),
      h.blockquote.class("overview-quote").children(
        h.p.children(`“${featuredQuote}”`),
        h.footer.children(h.a.attr("href", featuredPost).attr("target", "_blank").attr("rel", "noopener noreferrer").children("@brenzgarage ↗")),
      ),
      h.div.class("overview-actions").children(
        h.a.attr("href", wheelHref(featuredWheel)).class("atlas-button is-primary").children("Study the CSL"),
        h.p.class("overview-hint").children("Or pick any of the 63 catalogue positions from the chart."),
      ),
    ),
  );
}

export function wheelStage(wheel: Wheel, requested: WheelView, photo: number, h: HtmlBuilder<Message>) {
  const view = resolveView(wheel, requested);
  const photos = view === "Chart" ? [] : mediaOf(wheel, view);
  const index = Array.isReadonlyArrayNonEmpty(photos) ? ((photo % photos.length) + photos.length) % photos.length : 0;
  const current = Array.get(photos, index);
  return h.main.attr("id", "main-content").ref(Html.ref("main-content", "main")).class("atlas-stage").attr("tabindex", "-1")
    .attr("aria-labelledby", "atlas-title").on("keydown", (event) => stageKey(event, index, photos.length), { preventDefault: true }).children(
      stageHeader(wheel, h),
      imageViewSwitch(wheel, view, h),
      h.figure.class(`stage-figure is-${view.toLowerCase()}`).children(
        Option.match(current, { onNone: () => chartFigure(wheel, h), onSome: (media) => photoFigure(media, h) }),
        Option.match(current, { onNone: () => chartCaption(wheel, h), onSome: (media) => photoCaption(media, h) }),
      ),
      photoNavigation(photos, index, h),
    );
}

function stageHeader(wheel: Wheel, h: HtmlBuilder<Message>) {
  const position = catalogue.findIndex((entry) => entry.id === wheel.id);
  const previous = Array.get(catalogue, (position - 1 + catalogue.length) % catalogue.length);
  const next = Array.get(catalogue, (position + 1) % catalogue.length);
  return h.header.class("stage-header").children(
    h.a.attr("href", "/wheels/").class("atlas-button").attr("aria-keyshortcuts", "Escape").children("← Overview"),
    h.div.class("stage-title").children(
      h.p.class("atlas-kicker").children(wheel.label, " · ", h.span.class(`id-badge is-${wheel.identification.toLowerCase()}`).children(identificationLabel(wheel))),
      h.h1.attr("id", "atlas-title").ref(Html.ref("atlas-title", "h1")).attr("tabindex", "-1").children(wheel.name),
      h.p.class("stage-meta").children(wheel.family, " · ", wheel.models || "Applications not established"),
    ),
    h.nav.class("stage-adjacent").attr("aria-label", "Adjacent wheels").children(
      Option.toArray(Option.map(previous, (entry) => h.a.attr("href", wheelHref(entry)).class("atlas-button is-icon").attr("aria-label", `Previous wheel: ${entry.label}`).children("‹"))),
      Option.toArray(Option.map(next, (entry) => h.a.attr("href", wheelHref(entry)).class("atlas-button is-icon").attr("aria-label", `Next wheel: ${entry.label}`).children("›"))),
    ),
  );
}

function identificationLabel(wheel: Wheel): string {
  return Match.value(wheel.identification).pipe(
    Match.when("Printed", () => "Printed style number"),
    Match.when("Candidate", () => "Unnumbered, candidate only"),
    Match.when("Unresolved", () => "Unnumbered, unresolved"),
    Match.when("Reference", () => "Extra reference"),
    Match.exhaustive,
  );
}

function photoFigure(media: Media, h: HtmlBuilder<Message>) {
  return h.div.class("stage-image").children(
    h.img.key(media.src).attr("src", media.src).attr("alt", `${media.subject}. ${media.match}.`)
      .attr("width", String(media.width)).attr("height", String(media.height))
      .style({ maxInlineSize: `min(100% - 1.5rem, ${media.width}px)`, maxBlockSize: `min(100% - 1.5rem, ${media.height}px)` })
      .attr("decoding", "async"),
  );
}

function chartFigure(wheel: Wheel, h: HtmlBuilder<Message>) {
  return h.div.class("stage-image is-chart").children(
    h.img.attr("src", wheel.tile).attr("alt", `Original chart crop: ${wheel.alt}`).attr("width", "71").attr("height", "88"),
  );
}

function chartCaption(wheel: Wheel, h: HtmlBuilder<Message>) {
  const message = Array.isReadonlyArrayEmpty(wheel.media)
    ? "No verified photograph for this position. Shown is the original chart crop, 71 × 88 px, enlarged."
    : "Original chart crop, 71 × 88 px, enlarged. Not a higher-resolution image.";
  return h.figcaption.class("stage-caption").children(h.p.children(message), h.p.class("caption-detail").children(wheel.reference));
}

function photoCaption(media: Media, h: HtmlBuilder<Message>) {
  const lowResolution = Math.max(media.originalWidth, media.originalHeight) < 800;
  return h.figcaption.class("stage-caption").children(
    h.p.children(media.subject),
    h.p.class("caption-detail").children(
      h.span.class(`match-badge is-${media.match === "Visual match" ? "match" : "caution"}`).children(media.match),
      ` ${media.originalWidth} × ${media.originalHeight}`,
      lowResolution ? h.strong.children(" · low resolution") : null,
      " · ",
      h.a.attr("href", media.sourcePage).attr("target", "_blank").attr("rel", "noopener noreferrer").children(`${media.credit} ↗`),
      media.licence.startsWith("CC") ? ` · ${media.licence}` : null,
    ),
  );
}

function stageKey(event: Html.KeyPayload, index: number, count: number): Message | undefined {
  if (event.alt || event.ctrl || event.meta || event.shift || event.composing) { return undefined; }
  if (event.key === "Escape") { return PressedWheelKey({ href: "/wheels/" }); }
  if (count < 2) { return undefined; }
  if (event.key === "ArrowLeft") { return PressedWheelPhotoKey({ index: (index - 1 + count) % count }); }
  if (event.key === "ArrowRight") { return PressedWheelPhotoKey({ index: (index + 1) % count }); }
  return undefined;
}
