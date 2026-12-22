import { ArtistCredit } from "./ArtistCredit";
import { CoverTile, TileGrid } from "./CoverTile";
import { count } from "./counts";
import { pickArt } from "./cover-url";
import { albumCreditHref, isSpotifySample, namesFor } from "./credit-links";
import { Section } from "./PageSection";
import { albumHref } from "./route";
import { Message, Room } from "./room";
import type { Model } from "./room";

const forgottenShown = 8;
const month = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric" });

const heading = {
  title: "Remember these?",
  holds: "albums",
  note: "You played them a lot, then not for six months",
  class: "forgotten",
} as const;
const blank = "\u00a0";

const lastPlayed = Room.fragment((h, text: string) => h.span.class("tile-meta").children(text));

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
        extra: lastPlayed(h, blank),
      }),
    ),
    "rack",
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
      action:
        albums.length > forgottenShown
          ? h.button
              .class("divider-action")
              .attr("type", "button")
              .on("click", Message.TurnedForgotten())
              .children("Show others")
          : null,
    },
    [
      TileGrid(
        h,
        shown.map((album) =>
          CoverTile(h, {
            key: `${album.sample}:${album.title}`,
            title: album.title,
            href: albumHref(album.albumRef) ?? albumCreditHref(album.detail, album.title),
            art: pickArt(null, album.albumRef, album.sample),
            credit: ArtistCredit(
              h,
              album.detail,
              undefined,
              namesFor(isSpotifySample(album.sample), m.creditNames),
            ),
            meta: count(album.plays, "play"),
            extra: lastPlayed(h, `Last in ${month.format(album.last)}`),
          }),
        ),
        "rack",
      ),
    ],
  );
});
