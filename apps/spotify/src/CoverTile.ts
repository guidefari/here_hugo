import { spotifyTargetFromUrl } from "../shared/owner-player";
import { icons } from "./icons";
import { QueueButton } from "./OwnerPlayerControls";
import type { OwnerPlayback } from "./OwnerPlayerControls";
import { albumTarget } from "./route";
import { Cover, Icon, Message, Room } from "./room";
import type { CoverSlot } from "./room";
import type { Slot, Slots } from "./slot";
import { VirtualList } from "@effect/ui-kit";

export type TileInput = Input;

type Input = {
  readonly key: string;
  readonly title: string;
  readonly href: string | null;
  readonly external?: boolean;
  readonly art: string | null;
  readonly slot?: CoverSlot | undefined;
  readonly picture?: Slot;
  readonly credit?: Slot;
  readonly rank?: number | null;
  readonly meta?: string | null;
  readonly extra?: Slot;
  readonly expanded?: boolean;
  readonly playback?: OwnerPlayback;
  readonly playUrl?: string | null;
};

function playableUrl(href: string | null) {
  const album = albumTarget(href ?? "");
  if (album?.service === "spotify") {
    return `https://open.spotify.com/album/${album.id}`;
  }
  return spotifyTargetFromUrl(href)?.contextUri ? href : null;
}

const TileActions = Room.fragment((h, { href, title, playback, playUrl }: Input) => {
  const url = playableUrl(playUrl ?? href);
  if (!url || !playback) {
    return null;
  }
  return h.div.class("tile-actions").children(
    spotifyTargetFromUrl(url)?.contextUri?.startsWith("spotify:album:")
      ? QueueButton(h, { url, title, playback, class: "tile-queue" })
      : null,
    h.button
      .class("tile-play")
      .attr("type", "button")
      .attr("title", "Play")
      .attr("aria-label", `Play ${title}`)
      .attr("aria-disabled", playback.ready ? undefined : "true")
      .on("click", Message.OwnerPlay({ url }))
      .children(Icon(h, icons.play)),
  );
});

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

const TileBody = Room.fragment((h, tile: Input) => [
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
  TileActions(h, tile),
]);

export const CoverTile = Room.fragment((h, tile: Input) =>
  h.li
    .key(tile.key)
    .class("tile")
    .attr("data-open", tile.expanded ? "" : undefined)
    .children(...TileBody(h, tile)),
);

export const VirtualTiles = Room.fragment((h, tiles: ReadonlyArray<Input>) =>
  VirtualList(h, {
    props: {
      keys: tiles.map((tile) => tile.key),
      itemSize: 260,
      overscan: 3,
      initialCount: 24,
    },
    view: (list) =>
      list.list(h.ol.class("tiles is-virtual")).children(
        list.items.map((index) => {
          const tile = tiles[index];
          return tile
            ? list
                .item({ element: h.li.key(tile.key).class("tile"), index })
                .children(...TileBody(h, tile))
            : null;
        }),
      ),
  }),
);

export const TileGrid = Room.fragment(
  (h, tiles: Slots, layout: "wall" | "rack" | "thumbs" | "feature" = "wall") =>
    h.ol.class(layout === "wall" ? "tiles" : `tiles is-${layout}`).children(...tiles),
);
