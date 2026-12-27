import { BoxGeometry, CylinderGeometry } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { cylinders } from "../engine";
import type { Assembly } from "./assembly";
import { merge, turned } from "./geometry";
import { blockLength, cylinderX, deckHeight, headTop, mainJournalX } from "./layout";

export function blockDetails({ variant, finishes, add }: Assembly) {
  const alloy = finishes.finish("block", "aluminium", true);
  const brass = finishes.finish("block", "brass", true);

  const barrel = turned(
    [
      [variant.bore / 2 + 3, 82],
      [variant.bore / 2 + 7, 82],
      [variant.bore / 2 + 11, 108],
      [variant.bore / 2 + 11, deckHeight - 18],
      [variant.bore / 2 + 6, deckHeight - 14],
      [variant.bore / 2 + 3, deckHeight - 14],
      [variant.bore / 2 + 3, 82],
    ],
    36,
  );
  add(
    "block",
    merge(...cylinders.map((cylinder) => barrel.clone().translate(cylinderX(cylinder), 0, 0))),
    alloy,
  );
  barrel.dispose();

  const skirtLatticeX = Array.from(
    { length: 13 },
    (_, index) => -blockLength / 2 + 24 + (index / 12) * (blockLength - 48),
  );
  const latticePieces = [-1, 1].flatMap((side) => {
    const wallZ = side * 98;
    const horizontals = [-48, -14, 22, 48].map((y) =>
      new BoxGeometry(blockLength - 28, 4.5, 5).translate(0, y, wallZ),
    );
    const verticals = skirtLatticeX.map((x) => new BoxGeometry(4.5, 98, 5).translate(x, 0, wallZ));
    const mountBosses = [
      new CylinderGeometry(10, 11, 10, 16).rotateX(Math.PI / 2).translate(-68, 12, side * 99),
      new CylinderGeometry(10, 11, 10, 16).rotateX(Math.PI / 2).translate(18, 12, side * 99),
      new CylinderGeometry(10, 11, 10, 16).rotateX(Math.PI / 2).translate(-25, -24, side * 99),
      new CylinderGeometry(10, 11, 10, 16).rotateX(Math.PI / 2).translate(62, -24, side * 99),
    ];
    const rearBrace = new BoxGeometry(6, 104, 6)
      .rotateZ(0.86)
      .translate(blockLength / 2 - 48, 86, side * 72);
    const upperWebs = mainJournalX
      .slice(1, -1)
      .map((x) => new RoundedBoxGeometry(7, 112, 6, 2, 1.5).translate(x, 140, side * 63));
    return [...horizontals, ...verticals, ...mountBosses, rearBrace, ...upperWebs];
  });

  const blockDrainBoss = new CylinderGeometry(10, 12, 10, 16)
    .rotateX(Math.PI / 2)
    .translate(cylinderX(5) - 20, 118, -67);

  add("block", merge(...latticePieces, blockDrainBoss), alloy);
  add(
    "block",
    new CylinderGeometry(6.5, 6.5, 8, 6)
      .rotateX(Math.PI / 2)
      .translate(cylinderX(5) - 20, 118, -74),
    brass,
  );
}

export function coverDetails({ finishes, add }: Assembly) {
  const plastic = finishes.finish("valve-cover", "plastic", true);
  const steel = finishes.finish("valve-cover", "steel");
  const rubber = finishes.finish("valve-cover", "rubber");
  const rim = headTop + 3.5;

  const perimeterBoltX = [-292, -224, -136, -45, 45, 136, 224, 272];
  const boltPockets = [-1, 1].flatMap((side) =>
    perimeterBoltX.map((x) =>
      turned(
        [
          [5, 0],
          [11, 0],
          [11.5, 3],
          [10, 10],
          [5.5, 10],
          [5, 0],
        ],
        16,
      ).translate(x, rim + 1, side * 93),
    ),
  );

  const sideRibs = [-1, 1].flatMap((side) =>
    Array.from({ length: 14 }, (_, index) => {
      const x = -270 + (index / 13) * 532;
      return new BoxGeometry(3, 14, 3.5).translate(x, rim + 10, side * 92);
    }),
  );

  const lowerBead = [-1, 1].map((side) =>
    new BoxGeometry(blockLength + 30, 3.5, 3).translate(-18, rim + 6, side * 94),
  );

  const plugCollars = cylinders.map((cylinder) =>
    turned(
      [
        [12, 0],
        [17, 0],
        [17, 10],
        [12, 10],
        [12, 0],
      ],
      22,
    ).translate(cylinderX(cylinder), rim + 11, 0),
  );

  const exhaustClips = cylinders.map((cylinder) =>
    new BoxGeometry(9, 5, 7).translate(cylinderX(cylinder), rim + 48, -48),
  );

  add(
    "valve-cover",
    merge(...boltPockets, ...sideRibs, ...lowerBead, ...plugCollars, ...exhaustClips),
    plastic,
  );

  const boltGrommets = [-1, 1].flatMap((side) =>
    perimeterBoltX.map((x) =>
      new CylinderGeometry(8, 8, 3.5, 14).translate(x, rim + 11.5, side * 93),
    ),
  );
  add("valve-cover", merge(...boltGrommets), rubber);

  const acornNuts = [-1, 1].flatMap((side) =>
    perimeterBoltX.map((x) =>
      new CylinderGeometry(4.5, 4.5, 6, 6).translate(x, rim + 15, side * 93),
    ),
  );
  const coilTrayRails = [-1, 1].map((side) =>
    new BoxGeometry(blockLength - 46, 2.5, 7).translate(0, rim + 14.5, side * 19),
  );
  add("valve-cover", merge(...acornNuts, ...coilTrayRails), steel);
}
