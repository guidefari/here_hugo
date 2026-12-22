import type { HtmlBuilder } from "../ui-types";
import type { Message } from "../app";
import { covers } from "../moodboard/covers";
import { catalogue } from "../wheels/catalogue";
import { moduleNumber } from "../foundations/map";
import { modules, strands } from "../foundations/curriculum";
import { cylinders, firingAngle, strokeAt } from "../m54/engine";
import { rooms } from "../rooms";
import type { Room } from "../rooms";

const noise = (index: number, salt: number) => {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
};

const gpuDots = Array.from({ length: 150 }, (_, index) => ({
  x: noise(index, 1) * 100,
  y: noise(index, 2) * 100,
  size: 2 + noise(index, 3) ** 2 * 9,
  delay: noise(index, 4) * 7,
  lit: noise(index, 5) > 0.82,
}));

const wheelTiles = catalogue.filter((_, index) => index % 5 === 2).slice(0, 12);

const pistonDepth = (degrees: number) => (1 - Math.cos((degrees * Math.PI) / 180)) / 2;
const bores = cylinders.map((cylinder) => ({
  cylinder,
  stroke: strokeAt(cylinder, 60).toLowerCase(),
  rest: pistonDepth(60 - firingAngle(cylinder)),
  turned: pistonDepth(180 - firingAngle(cylinder)),
}));

export function roomTilesView(h: HtmlBuilder<Message>) {
  const tiles = rooms.filter((room) => room.id !== "library");
  return h.section
    .class("floor-plan")
    .attr("id", "rooms")
    .attr("aria-labelledby", "rooms-heading")
    .children(
      h.div
        .class("floor-plan-heading")
        .children(
          h.h2.attr("id", "rooms-heading").children("The rooms"),
          h.p.children(
            "Each one is its own small world. The compass in the corner follows you into all of them.",
          ),
        ),
      h.ol.class("room-tiles").children(
        tiles.map((room) =>
          h.li
            .key(room.id)
            .class(`room-tile is-${room.id}`)
            .children(
              artView(room, h),
              h.div
                .class("room-tile-copy")
                .children(
                  h.p
                    .class("room-tile-kicker")
                    .children(h.span.class("room-tile-number").children(room.number), room.kicker),
                  h.h3.children(roomLink(room, h).children(room.title)),
                  h.p.class("room-tile-blurb").children(room.blurb),
                  h.p
                    .class("room-tile-key")
                    .attr("aria-hidden", "true")
                    .children(h.kbd.children("g"), h.kbd.children(room.key)),
                ),
            ),
        ),
      ),
    );
}

function roomLink(room: Room, h: HtmlBuilder<Message>) {
  const link = h.a.attr("href", room.href);
  return room.reload ? link.attr("target", "_top") : link;
}

function artView(room: Room, h: HtmlBuilder<Message>) {
  const art = h.div.class("room-art").attr("aria-hidden", "true");
  switch (room.id) {
    case "foundations":
      return art.children(
        h.div.class("art-strands").children(
          strands.map((strand) =>
            h.div
              .key(strand.id)
              .class(`art-strand is-${strand.id}`)
              .children(
                modules
                  .filter((module) => module.strand === strand.id)
                  .map((module) => h.span.key(module.id).children(moduleNumber(module))),
              ),
          ),
        ),
      );
    case "moodboard":
      return art.style({ "--room-field": covers[0].palette[0]?.hex ?? "#3C4435" }).children(
        h.div.class("art-covers").children(
          covers.map((cover, index) =>
            h.img
              .key(cover.id)
              .attr("src", `/moodboard/${cover.id}.jpg`)
              .attr("alt", "")
              .attr("loading", "lazy")
              .attr("decoding", "async")
              .style({ "--i": String(index - (covers.length - 1) / 2) }),
          ),
        ),
      );
    case "wheels":
      return art.children(
        h.div
          .class("art-wheels")
          .children(
            wheelTiles.map((wheel) =>
              h.img
                .key(wheel.id)
                .attr("src", wheel.tile)
                .attr("alt", "")
                .attr("width", "71")
                .attr("height", "88")
                .attr("loading", "lazy")
                .attr("decoding", "async"),
            ),
          ),
      );
    case "gpu":
      return art.children(
        h.div.class("art-dots").children(
          gpuDots.map((dot, index) =>
            h.span
              .key(String(index))
              .class(dot.lit ? "is-lit" : "")
              .style({
                "--x": `${dot.x.toFixed(2)}%`,
                "--y": `${dot.y.toFixed(2)}%`,
                "--s": `${dot.size.toFixed(2)}px`,
                "--d": `${dot.delay.toFixed(2)}s`,
              }),
          ),
        ),
      );
    case "engine":
      return art.children(
        h.div.class("art-bores").children(
          bores.map(({ cylinder, stroke, rest, turned }) =>
            h.div
              .key(String(cylinder))
              .class(`art-bore is-${stroke}`)
              .style({ "--rest": rest.toFixed(3), "--turned": turned.toFixed(3) })
              .children(h.span.children(String(cylinder))),
          ),
        ),
      );
    case "library":
      return art;
  }
}
