import { Html } from "@effect/ui/html";
import type { HtmlBuilder } from "../ui-types";
import { PressedCoverArrow } from "../app";
import type { Message } from "../app";
import { covers, paletteCss, selectedCover } from "./covers";
import type { Cover } from "./covers";
import { compassChipView } from "../compass/view";
import "./styles.css";

export function moodboardView(anchor: string, h: HtmlBuilder<Message>) {
  const cover = selectedCover(anchor);
  const index = covers.findIndex((entry) => entry.id === cover.id);
  const previous = covers.at((index + covers.length - 1) % covers.length) ?? covers[0];
  const next = covers.at((index + 1) % covers.length) ?? covers[0];
  return h.div.class("cover-room").attr("id", cover.id).ref(Html.ref(cover.id, "div")).attr("tabindex", "-1")
    .style({
      "--room-field": cover.palette[0]?.hex ?? "#3C4435",
      "--room-ink": cover.ink,
      "--room-accent": cover.palette[1]?.hex ?? "#BEA962",
    })
    .on("keydown", (event) => arrowMessage(event, previous, next), { preventDefault: true })
    .children(
      h.header.class("room-header").children(
        h.h1.children("Judging books by their covers ", h.span.children("(jk jk)")),
        compassChipView(h),
      ),
      coverDock(cover, previous, next, h),
      h.section.class("room-stage").attr("aria-label", "Focused cover").children(
        h.div.class("room-slides").children(covers.map((entry, entryIndex) =>
          h.div.key(entry.id).class(`room-slide${entry.id === cover.id ? " is-active" : ""}`)
            .style({ "--slide-offset": `${(entryIndex - index) * 28}px` })
            .attr("aria-hidden", String(entry.id !== cover.id)).attr("inert", entry.id !== cover.id ? "" : undefined).children(
              h.a.attr("href", `/moodboard/${entry.id}.jpg`).attr("target", "_blank").attr("rel", "noopener")
                .attr("aria-label", `Open full-size cover: ${entry.title}`).children(
                  h.img.attr("src", `/moodboard/${entry.id}.jpg`).attr("alt", entry.alt)
                    .attr("decoding", "async").attr("loading", "eager"),
                ),
            ))),
        h.div.class("room-caption").attr("role", "status").children(
          h.h2.attr("id", "active-cover-title").children(cover.title),
          h.p.children(cover.author),
        ),
      ),
      paletteView(cover, h),
      h.footer.class("room-footer").children(
        h.a.attr("href", `https://x.com/BookNoteApp/status/2124639562773520461/photo/${cover.photo}`)
          .attr("target", "_blank").attr("rel", "noopener noreferrer").children("Original cover ↗"),
        h.span.class("room-keyboard-hint").children("↑ ↓ or ← → to explore"),
        h.span.children(`0${index + 1} / 0${covers.length}`),
      ),
    );
}

function arrowMessage(event: Html.KeyPayload, previous: Cover, next: Cover): Message | undefined {
  if (event.alt || event.ctrl || event.meta || event.shift || event.composing) {
    return undefined;
  }
  if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
    return PressedCoverArrow({ href: `/moodboard/#${previous.id}` });
  }
  if (event.key === "ArrowRight" || event.key === "ArrowDown") {
    return PressedCoverArrow({ href: `/moodboard/#${next.id}` });
  }
  return undefined;
}

function coverDock(cover: Cover, previous: Cover, next: Cover, h: HtmlBuilder<Message>) {
  return h.nav.class("cover-dock").attr("aria-label", "Choose a cover").children(
    h.a.class("dock-arrow").attr("href", `/moodboard/#${previous.id}`).attr("aria-label", "Previous cover").children("↑"),
    covers.map((entry) => h.a.key(entry.id).attr("href", `/moodboard/#${entry.id}`).class("dock-cover")
      .attr("aria-current", entry.id === cover.id ? "true" : "false")
      .attr("aria-label", `Study ${entry.title}`).attr("title", entry.title).children(
        h.img.attr("src", `/moodboard/${entry.id}.jpg`).attr("alt", "").attr("decoding", "async"),
        h.span.class("dock-tooltip").children(entry.title),
      )),
    h.a.class("dock-arrow").attr("href", `/moodboard/#${next.id}`).attr("aria-label", "Next cover").children("↓"),
  );
}

function paletteView(cover: Cover, h: HtmlBuilder<Message>) {
  return h.section.class("room-palette").attr("aria-label", "Cover colour palette").children(
    h.div.class("palette-heading").children(
      h.h3.children("Palette"),
      h.a.attr("href", `data:text/css;charset=utf-8,${encodeURIComponent(paletteCss(cover))}`)
        .attr("download", `${cover.id}-palette.css`).children("Save CSS ↓"),
    ),
    h.ul.children(cover.palette.map((color) => h.li.key(color.hex).children(
      h.div.class("palette-chip").style({ backgroundColor: color.hex }).attr("aria-hidden", "true"),
      h.code.children(color.hex),
    ))),
    h.span.class("palette-note").children("Sampled sRGB"),
  );
}
