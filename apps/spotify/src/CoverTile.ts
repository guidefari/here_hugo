import { Cover, Room } from "./room";
import type { CoverSlot } from "./room";
import type { Slot, Slots } from "./slot";

type Input = {
  readonly key: string;
  readonly title: string;
  readonly href: string | null;
  readonly external?: boolean;
  readonly art: string | null;
  readonly slot?: CoverSlot;
  readonly picture?: Slot;
  readonly credit?: Slot;
  readonly rank?: number | null;
  readonly meta?: string | null;
  readonly extra?: Slot;
  readonly expanded?: boolean;
};

const TileTitle = Room.fragment((h, { title, href, external, expanded }: Input) => {
  if (!href) {
    return title;
  }
  const link = h.a
    .attr("title", title)
    .attr("href", href)
    .attr("aria-expanded", expanded === undefined ? undefined : expanded ? "true" : "false");
  return external
    ? link
        .attr("target", "_blank")
        .attr("rel", "noreferrer")
        .children(title, h.span.class("visually-hidden").children(" (opens in a new tab)"))
    : link.children(title);
});

export const CoverTile = Room.fragment((h, tile: Input) =>
  h.li
    .key(tile.key)
    .class("tile")
    .attr("data-open", tile.expanded ? "" : undefined)
    .children(
      tile.picture ?? Cover(h, tile.art, tile.title, tile.slot),
      h.strong.class("tile-title").children(TileTitle(h, tile)),
      tile.credit ? h.span.class("tile-credit").children(tile.credit) : null,
      tile.rank || tile.meta
        ? h.span
            .class("tile-meta")
            .children(
              tile.rank ? h.span.class("tile-rank").children(`No. ${tile.rank}`) : null,
              tile.meta ? h.span.children(tile.meta) : null,
            )
        : null,
      tile.extra ? h.div.class("tile-extra").children(tile.extra) : null,
    ),
);

export const TileGrid = Room.fragment(
  (h, tiles: Slots, layout: "wall" | "rack" | "thumbs" = "wall") =>
    h.ol.class(layout === "wall" ? "tiles" : `tiles is-${layout}`).children(...tiles),
);
