import {
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Shape,
  TorusGeometry,
  Vector2,
} from "three";
import { cylinders } from "../engine";
import type { Assembly } from "./assembly";
import { alongX, arc, frame, merge, plate, roundedRectangle, turned } from "./geometry";
import type { Hole, Point } from "./geometry";
import {
  blockLength,
  boltX,
  boltZ,
  coverGasketLift,
  cylinderX,
  deckHeight,
  exhaustBank,
  headTop,
  intakeBank,
  mainJournalX,
  panGasketLift,
} from "./layout";

const upperWidth = 126;
const skirtWidth = 196;
const skirtBottom = -58;
const headWidth = 186;

const boreHoles = (radius: number): ReadonlyArray<Hole> =>
  cylinders.map((cylinder) => ({ x: cylinderX(cylinder), z: 0, radius }));
const boltHoles = (radius: number): ReadonlyArray<Hole> =>
  boltX.flatMap((x) => [-boltZ, boltZ].map((z) => ({ x, z, radius })));

export function buildBlock({ variant, finishes, add }: Assembly) {
  const alloy = finishes.finish("block", "aluminium", true);
  const iron = finishes.finish("block", "iron", true);
  const linerOuter = variant.bore / 2 + 2.4;

  const deck = roundedRectangle(blockLength, upperWidth, 16);
  const coolant = cylinders.flatMap((cylinder) =>
    [-1, 1].flatMap((side) =>
      [-17, 17].map((offset): Hole => ({
        x: cylinderX(cylinder) + offset,
        z: side * 53,
        radius: 4,
      })),
    ),
  );
  add(
    "block",
    plate(
      deck,
      [...boreHoles(linerOuter), ...boltHoles(5.5), ...coolant],
      14,
      deckHeight - 14.4,
      1,
    ),
    alloy,
  );
  add("block", plate(deck, boreHoles(linerOuter), 12, 74), alloy);
  add("block", frame(blockLength, upperWidth, 6, 16, deckHeight - 100, 86), alloy);

  const shoulder = skirtWidth / 2;
  const walls = [-1, 1].map((side) => {
    const outline: ReadonlyArray<Point> = [
      [86, side * (upperWidth / 2 - 6)],
      [86, side * (upperWidth / 2)],
      [42, side * shoulder],
      [skirtBottom, side * shoulder],
      [skirtBottom, side * (shoulder - 7)],
      [39, side * (shoulder - 7)],
      [74, side * (upperWidth / 2 - 6)],
    ];
    return alongX(outline, blockLength);
  });
  add("block", merge(...walls), alloy);

  const bulkhead: ReadonlyArray<Point> = [
    [76, -(upperWidth / 2 - 4)],
    [40, -(shoulder - 6)],
    [0, -(shoulder - 6)],
    [0, -32],
    ...arc([0, 0], 32, -Math.PI / 2, Math.PI / 2, 24),
    [0, 32],
    [0, shoulder - 6],
    [40, shoulder - 6],
    [76, upperWidth / 2 - 4],
  ];
  add("block", merge(...mainJournalX.map((x) => alongX(bulkhead, 17, x))), alloy);
  const cap: ReadonlyArray<Point> = [
    [0, -54],
    [0, -31],
    ...arc([0, 0], 31, -Math.PI / 2, -Math.PI * 1.5, 24),
    [0, 54],
    [-30, 50],
    [-44, 30],
    [-44, -30],
    [-30, -50],
  ];
  add("block", merge(...mainJournalX.map((x) => alongX(cap, 17, x))), iron);

  const inner = variant.bore / 2;
  const liner = turned(
    [
      [inner, 72],
      [linerOuter, 72],
      [linerOuter, deckHeight - 0.3],
      [inner, deckHeight - 0.3],
      [inner, 72],
    ],
    64,
  );
  add(
    "block",
    merge(...cylinders.map((cylinder) => liner.clone().translate(cylinderX(cylinder), 0, 0))),
    iron,
  );
  liner.dispose();
}

export function buildHeadGasket({ variant, finishes, add }: Assembly) {
  const outline = roundedRectangle(blockLength, upperWidth, 16);
  const passages = cylinders.flatMap((cylinder) =>
    [-1, 1].flatMap((side) =>
      [-17, 17].map((offset): Hole => ({
        x: cylinderX(cylinder) + offset,
        z: side * 53,
        radius: cylinder % 2 ? 3 : 2.2,
      })),
    ),
  );
  add(
    "head-gasket",
    plate(
      outline,
      [...boreHoles(variant.bore / 2 + 1.2), ...boltHoles(6), ...passages],
      1.4,
      deckHeight,
    ),
    finishes.finish("head-gasket", "steel"),
  );
  const beads = cylinders.map((cylinder) =>
    new TorusGeometry(variant.bore / 2 + 2.2, 1.1, 8, 64)
      .rotateX(Math.PI / 2)
      .translate(cylinderX(cylinder), deckHeight + 0.9, 0),
  );
  add("head-gasket", merge(...beads), finishes.finish("head-gasket", "gasket"));
}

export function buildHead({ variant, finishes, add }: Assembly) {
  const alloy = finishes.finish("head", "aluminium", true);
  const steel = finishes.finish("head", "steel", true);
  const bolt = finishes.finish("head", "dark");
  const base = deckHeight + 1.4;
  const deck = roundedRectangle(blockLength, upperWidth + 6, 16);
  const seatRadius = variant.valves.intake / 2 + 1;
  const openings = cylinders.flatMap((cylinder) =>
    [-1, 1].flatMap((side) =>
      [-17, 17].map((offset): Hole => ({
        x: cylinderX(cylinder) + offset,
        z: side * 17.5,
        radius: side > 0 ? seatRadius : variant.valves.exhaust / 2 + 1,
      })),
    ),
  );
  add("head", plate(deck, [...openings, ...boltHoles(6)], 11, base + 5), alloy);
  add("head", frame(blockLength, upperWidth + 6, 7, 16, 6, base), alloy);

  const flare = [-1, 1].map((side) => {
    const low = side * (upperWidth / 2 + 3);
    const high = side * (headWidth / 2);
    const outline: ReadonlyArray<Point> = [
      [base + 5, low - side * 7],
      [base + 5, low],
      [base + 34, high],
      [headTop, high],
      [headTop, high - side * 7],
      [base + 37, high - side * 7],
    ];
    const ports = cylinders.map((cylinder) =>
      new TorusGeometry(17, 3.6, 10, 36)
        .scale(1.35, 1, 1)
        .translate(cylinderX(cylinder), base + 60, high),
    );
    return merge(alongX(outline, blockLength), ...ports);
  });
  add("head", merge(...flare), alloy);
  add(
    "head",
    merge(
      ...[-1, 1].map((end) =>
        new BoxGeometry(7, headTop - base - 5, headWidth - 14).translate(
          end * (blockLength / 2 - 3.5),
          (headTop + base + 5) / 2,
          0,
        ),
      ),
    ),
    alloy,
  );

  const ledges = [intakeBank, exhaustBank].flatMap(({ cam }) =>
    mainJournalX.map((x) => {
      const outline: ReadonlyArray<Point> = [
        [cam.y - 26, cam.z - 24],
        [cam.y, cam.z - 24],
        [cam.y, cam.z - 13.5],
        ...arc([cam.y, cam.z], 13.5, -Math.PI / 2, -Math.PI * 1.5, 18),
        [cam.y, cam.z + 24],
        [cam.y - 26, cam.z + 24],
      ];
      return alongX(outline, 13, x * 0.985);
    }),
  );
  add("head", merge(...ledges), alloy);

  add(
    "head",
    merge(
      ...cylinders.map((cylinder) =>
        turned(
          [
            [8, base + 10],
            [12, base + 10],
            [14, headTop + 14],
            [11, headTop + 14],
            [8, base + 10],
          ],
          28,
        ).translate(cylinderX(cylinder), 0, 0),
      ),
    ),
    alloy,
  );
  add(
    "head",
    merge(
      ...cylinders.map((cylinder) =>
        turned(
          [
            [0, base - 2],
            [2, base - 2],
            [2, base + 3],
            [6, base + 3],
            [6, base + 24],
            [9, base + 24],
            [9, base + 32],
            [5, base + 32],
            [4, base + 62],
            [0, base + 62],
          ],
          20,
        ).translate(cylinderX(cylinder), 0, 0),
      ),
    ),
    steel,
  );
  add(
    "head",
    merge(
      ...boltX.flatMap((x) =>
        [-boltZ, boltZ].map((z) =>
          merge(
            new CylinderGeometry(5, 5, 104, 14).translate(x, base - 30, z),
            new CylinderGeometry(8.5, 8.5, 9, 14).translate(x, base + 22, z),
          ),
        ),
      ),
    ),
    bolt,
  );
}

export function buildPan({ finishes, add }: Assembly) {
  const alloy = finishes.finish("oil-pan", "aluminium", true);
  const top = skirtBottom - 2.4;
  add("oil-pan", frame(blockLength, skirtWidth, 15, 14, 9, top - 9), alloy);

  const gasket = add(
    "oil-pan",
    frame(blockLength, skirtWidth, 11, 14, 2.4, top),
    finishes.finish("oil-pan", "gasket"),
  );

  const shallow = -92;
  const deep = -158;
  const wall = 6;
  const half = blockLength / 2 - 6;
  const step = -60;
  const side: ReadonlyArray<readonly [number, number]> = [
    [-half, top - 4],
    [-half, shallow - 40],
    [-half + 14, deep],
    [step - 30, deep],
    [step + 12, shallow],
    [half, shallow],
    [half, top - 4],
  ];
  const profile = new Shape(side.map(([x, y]) => new Vector2(x, y)));
  const sides = [-1, 1].map((face) =>
    new ExtrudeGeometry(profile, { depth: wall, bevelEnabled: false }).translate(
      0,
      0,
      face * (skirtWidth / 2 - 12) - wall / 2,
    ),
  );
  const floor = side.slice(0, -1).flatMap(([x, y], index) => {
    const next = side[index + 1];
    if (!next) {
      return [];
    }
    const length = Math.hypot(next[0] - x, next[1] - y);
    return [
      new BoxGeometry(length + wall, wall, skirtWidth - 22)
        .rotateZ(Math.atan2(next[1] - y, next[0] - x))
        .translate((x + next[0]) / 2, (y + next[1]) / 2, 0),
    ];
  });
  add("oil-pan", merge(...sides, ...floor), alloy);
  add(
    "oil-pan",
    new CylinderGeometry(9, 9, 10, 6).translate(-170, deep - 6, -40),
    finishes.finish("oil-pan", "dark"),
  );
  return { gasket, gasketLift: panGasketLift };
}

export function buildCover({ finishes, add }: Assembly) {
  const plastic = finishes.finish("valve-cover", "plastic", true);
  const rubber = finishes.finish("valve-cover", "gasket");
  const rim = headTop + 3.5;
  const outer = frame(blockLength, headWidth, 5, 16, 3.5, headTop);
  const well = frame(blockLength - 74, 34, 4, 15, 3.5, headTop + 11);
  const gasket = add("valve-cover", merge(outer, well), rubber);

  add("valve-cover", frame(blockLength, headWidth, 10, 16, 8, rim), plastic);
  const roof = (side: number): ReadonlyArray<Point> => [
    [rim + 4, side * (headWidth / 2 - 1)],
    [rim + 28, side * (headWidth / 2 - 6)],
    [rim + 42, side * 66],
    [rim + 42, side * 40],
    [rim + 22, side * 21],
    [rim + 10, side * 21],
    [rim + 10, side * 16],
    [rim + 26, side * 16],
    [rim + 47, side * 37],
    [rim + 47, side * 68],
    [rim + 32, side * (headWidth / 2)],
    [rim + 4, side * (headWidth / 2 + 3)],
  ];
  add("valve-cover", merge(...[-1, 1].map((side) => alongX(roof(side), blockLength - 6))), plastic);
  const valley = roundedRectangle(blockLength - 6, 42, 6);
  add("valve-cover", plate(valley, boreHoles(13), 5, rim + 10), plastic);
  add(
    "valve-cover",
    merge(
      ...[-1, 1].flatMap((end) =>
        [-1, 1].map((side) =>
          alongX(
            [
              [rim + 4, side * 18],
              [rim + 24, side * 18],
              [rim + 44, side * 38],
              [rim + 44, side * 67],
              [rim + 30, side * (headWidth / 2 - 3)],
              [rim + 4, side * (headWidth / 2 - 3)],
            ],
            5,
            end * (blockLength / 2 - 5.5),
          ),
        ),
      ),
    ),
    plastic,
  );
  add(
    "valve-cover",
    merge(
      ...[-1, 1].flatMap((side) =>
        Array.from({ length: 6 }, (_, index) =>
          new CylinderGeometry(5.5, 5.5, 9, 6).translate(
            (index - 2.5) * 108,
            rim + 11,
            side * (headWidth / 2 - 4),
          ),
        ),
      ),
    ),
    finishes.finish("valve-cover", "steel"),
  );
  add("valve-cover", new CylinderGeometry(21, 23, 15, 32).translate(-190, rim + 52, 53), plastic);
  return { gasket, gasketLift: coverGasketLift };
}
