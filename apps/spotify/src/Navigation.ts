import { Room, Message } from "./room";
import type { Model } from "./room";
import { routeHref } from "./route";
import type { View } from "./route";
import { remindersAvailable, remindersEnabled } from "./data";

const links: ReadonlyArray<{ view: typeof View.Type; label: string }> = [
  { view: "recent", label: "Recent" },
  { view: "timeline", label: "Timeline" },
  { view: "history", label: "History" },
  { view: "artists", label: "Artists" },
  { view: "albums", label: "Albums" },
  { view: "tracks", label: "Tracks" },
  { view: "labels", label: "Labels" },
  { view: "saved", label: "Saved" },
  { view: "playlists", label: "Playlists" },
];

export const Navigation = Room.fragment((h, m: typeof Model.Type) =>
  h.nav
    .class("room-navigation")
    .attr("aria-label", "Music")
    .children(
      ...links.map((link) =>
        h.a
          .attr("href", routeHref(link.view, m.month))
          .attr("aria-current", m.view === link.view ? "page" : undefined)
          .children(link.label),
      ),
      remindersAvailable
        ? h.a
            .attr(
              "href",
              remindersEnabled ? "#/upcoming" : "https://music.guidefari.com/#/upcoming",
            )
            .attr("aria-current", m.view === "upcoming" ? "page" : undefined)
            .children("Upcoming")
        : null,
      m.archive
        ? h.button
            .on("click", Message.ToggledStats())
            .children(m.stats ? "Records" : "Archive stats")
        : null,
    ),
);
