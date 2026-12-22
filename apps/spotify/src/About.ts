import { Room, Icon } from "./room";
import type { Model } from "./room";
import { OwnerModeToggle } from "./OwnerPlayerControls";

const info = "M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18M12 11v5M12 8h.01";

export const AboutButton = Room.fragment((h) =>
  h.button
    .class("about-button")
    .attr("type", "button")
    .attr("popovertarget", "about")
    .attr("aria-label", "About this log")
    .children(Icon(h, info)),
);

export const About = Room.fragment((h, m?: typeof Model.Type) =>
  h.div
    .id("about")
    .class("about")
    .attr("role", "dialog")
    .attr("aria-labelledby", "about-title")
    .popover("auto", false)
    .children(
      h.div
        .class("about-head")
        .children(
          h.h2.id("about-title").children("About this log"),
          h.button
            .attr("type", "button")
            .attr("popovertarget", "about")
            .attr("popovertargetaction", "hide")
            .attr("autofocus", "")
            .children("Close"),
        ),
      h.p.children("Listening room is Guidefari’s public listening log."),
      h.p.children(
        "On air is read straight from the music service. The log is filled by a separate collector that can pause or run late, so the two can briefly disagree. The stand on Listening says when the log last updated.",
      ),
      h.p.children(
        "Spotify and Last.fm plays carry their real play times. Apple Music only shares a recently played list, so Apple songs sit in the same log at the time they first showed up there, marked “seen”, and never count as plays. When several appear at once, they’re grouped because the order they played in isn’t known.",
      ),
      h.p.children(
        "History is every Spotify play since 2018, plus Bandcamp plays counted since December 2026. Library is saved music, playlists and record labels, not listening.",
      ),
      h.p.children(
        "Charts count recorded plays, not minutes. “No time” means the time isn’t known; a written 0 is a real zero. Month counts on recording pages use UTC.",
      ),
      m ? OwnerModeToggle(h, m) : null,
    ),
);
