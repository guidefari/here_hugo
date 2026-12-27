import { CoverTile, TileGrid } from "./CoverTile";
import { Room } from "./room";
import type { Slot, Slots } from "./slot";

export const wallShown = 7;
const blank = "\u00a0";

type Input = {
  readonly title: string;
  readonly class: string;
  readonly actions?: Slot;
  readonly tiles: Slots | null;
};

export const Wall = Room.fragment((h, { title, actions, tiles, class: name }: Input) =>
  h.section
    .class(tiles ? `wall ${name}` : `wall ${name} is-waiting`)
    .attr("aria-label", title)
    .attr("aria-hidden", tiles ? undefined : "true")
    .children(
      h.div.class("wall-head").children(h.h2.children(title), actions ?? null),
      TileGrid(
        h,
        tiles ??
          Array.from({ length: wallShown }, (_, index) =>
            CoverTile(h, {
              key: `${name}-waiting-${index}`,
              title: blank,
              href: null,
              art: null,
              meta: blank,
            }),
          ),
        "feature",
      ),
    ),
);
