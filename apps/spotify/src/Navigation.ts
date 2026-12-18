import { Room, Message } from "./room";
import type { Model } from "./room";
import { routeHref } from "./route";
import type { View } from "./route";

const links: ReadonlyArray<{ view: typeof View.Type; label: string }> = [
  { view: "recent", label: "Recent" },
  { view: "artists", label: "Artists" },
  { view: "albums", label: "Albums" },
  { view: "tracks", label: "Tracks" },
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
      m.archive
        ? h.button
            .on("click", Message.ToggledStats())
            .children(m.stats ? "Records" : "Archive stats")
        : null,
    ),
);
