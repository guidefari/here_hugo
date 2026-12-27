import { ForgottenTile } from "./ForgottenTile";
import { ownerPlayback } from "./OwnerPlayerControls";
import { homeListHref } from "./route";
import { Room } from "./room";
import type { Model } from "./room";
import { Wall, wallShown } from "./Wall";

export const Forgotten = Room.fragment((h, m: typeof Model.Type) => {
  const heading = { title: "Remember these?", class: "forgotten" };
  if (!m.forgotten) {
    return Wall(h, { ...heading, tiles: null });
  }
  const { albums } = m.forgotten;
  if (!albums.length) {
    return null;
  }
  return Wall(h, {
    ...heading,
    actions: h.a.class("button").attr("href", homeListHref("forgotten")).children("See all"),
    tiles: albums.slice(0, wallShown).map((album, index) =>
      ForgottenTile(h, {
        album,
        commaNames: m.creditNames,
        playback: ownerPlayback(m),
        slot: index === 0 ? "behind" : "tile",
      }),
    ),
  });
});
