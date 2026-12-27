import { CoverTile, TileGrid } from "./CoverTile";
import { ForgottenTile } from "./ForgottenTile";
import { ownerPlayback } from "./OwnerPlayerControls";
import { Section } from "./PageSection";
import { homeListHref } from "./route";
import { Message, Room } from "./room";
import type { Model } from "./room";

const forgottenShown = 7;

const heading = {
  title: "Remember these?",
  holds: "albums",
  note: "You played them a lot, then not for six months",
  class: "forgotten",
} as const;
const blank = "\u00a0";

const Waiting = Room.fragment((h) =>
  TileGrid(
    h,
    Array.from({ length: forgottenShown }, (_, index) =>
      CoverTile(h, {
        key: `waiting-${index}`,
        title: blank,
        href: null,
        art: null,
        credit: blank,
        meta: blank,
      }),
    ),
    "feature",
  ),
);

export const Forgotten = Room.fragment((h, m: typeof Model.Type) => {
  if (!m.forgotten) {
    return h.div.attr("aria-hidden", "true").children(Section(h, heading, [Waiting(h)]));
  }
  const { albums } = m.forgotten;
  if (!albums.length) {
    return null;
  }
  const turns = Math.ceil(albums.length / forgottenShown);
  const start = (m.forgottenTurn % turns) * forgottenShown;
  const shown = albums.slice(start, start + forgottenShown);
  return Section(
    h,
    {
      ...heading,
      action: h.div
        .class("divider-actions")
        .children(
          turns > 1
            ? h.button
                .class("divider-action")
                .attr("type", "button")
                .on("click", Message.TurnedForgotten())
                .children("Show others")
            : null,
          h.a.class("divider-action").attr("href", homeListHref("forgotten")).children("See all"),
        ),
    },
    [
      TileGrid(
        h,
        shown.map((album, index) =>
          ForgottenTile(h, {
            album,
            commaNames: m.creditNames,
            playback: ownerPlayback(m),
            slot: index === 0 ? "behind" : "tile",
          }),
        ),
        "feature",
      ),
    ],
  );
});
