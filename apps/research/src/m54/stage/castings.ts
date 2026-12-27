import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, Path, Shape, TorusGeometry } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { cylinders } from "../engine";
import type { Assembly } from "./assembly";
import { blockDetails, coverDetails } from "./casting-details";
import { buildCoverGasket } from "./cover-gasket";
import { alongX, arc, frame, loftRings, merge, plate, roundedRectangle, turned } from "./geometry";
import type { Hole, Point, Point3 } from "./geometry";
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
const timingExtend = 40;

const boreHoles = (radius: number): ReadonlyArray<Hole> =>
  cylinders.map((cylinder) => ({ x: cylinderX(cylinder), z: 0, radius }));
const boltHoles = (radius: number): ReadonlyArray<Hole> =>
  boltX.flatMap((x) => [-boltZ, boltZ].map((z) => ({ x, z, radius })));

function roundedRectPath(cx: number, cy: number, width: number, height: number, radius: number) {
  const x0 = cx - width / 2;
  const x1 = cx + width / 2;
  const y0 = cy - height / 2;
  const y1 = cy + height / 2;
  return new Path()
    .moveTo(x0 + radius, y0)
    .lineTo(x1 - radius, y0)
    .quadraticCurveTo(x1, y0, x1, y0 + radius)
    .lineTo(x1, y1 - radius)
    .quadraticCurveTo(x1, y1, x1 - radius, y1)
    .lineTo(x0 + radius, y1)
    .quadraticCurveTo(x0, y1, x0, y1 - radius)
    .lineTo(x0, y0 + radius)
    .quadraticCurveTo(x0, y0, x0 + radius, y0);
}

function sampleArchRing(
  z0: number,
  z1: number,
  yBase: number,
  yPeak: number,
  shapePower: number,
  segments = 16,
): ReadonlyArray<readonly [y: number, z: number]> {
  const pts: Array<readonly [number, number]> = [];
  const mid = (z0 + z1) / 2;
  const half = (z1 - z0) / 2;
  const rise = yPeak - yBase;
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const z = mid - Math.sign(c) * Math.abs(c) ** shapePower * half;
    const y = yBase + s ** shapePower * rise;
    pts.push([y, z]);
  }
  pts.push([yBase, z1 - 4], [yBase, z0 + 4]);
  return pts;
}

export function buildBlock(assembly: Assembly) {
  const { variant, finishes, add } = assembly;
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
  blockDetails(assembly);
}

export function buildHeadGasket({ variant, finishes, add }: Assembly) {
  const outline = roundedRectangle(blockLength - 2, upperWidth - 2, 15);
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

  const portY = base + 60;
  const flare = [-1, 1].map((side) => {
    const low = side * (upperWidth / 2 + 3);
    const high = side * (headWidth / 2);
    const outline: ReadonlyArray<Point> = [
      [base + 5, low - side * 7],
      [base + 5, low],
      [base + 34, high],
      [base + 37, high - side * 7],
    ];
    const face = new Shape()
      .moveTo(-blockLength / 2, base + 34)
      .lineTo(blockLength / 2, base + 34)
      .lineTo(blockLength / 2, headTop)
      .lineTo(-blockLength / 2, headTop)
      .closePath();

    const padHeight = side > 0 ? 44 : 40;
    const padFace = new Shape()
      .moveTo(-blockLength / 2 + 14, portY - padHeight / 2)
      .lineTo(blockLength / 2 - 14, portY - padHeight / 2)
      .lineTo(blockLength / 2 - 14, portY + padHeight / 2)
      .lineTo(-blockLength / 2 + 14, portY + padHeight / 2)
      .closePath();

    for (const cylinder of cylinders) {
      const cx = cylinderX(cylinder);
      if (side > 0) {
        face.holes.push(roundedRectPath(cx, portY, 48, 30, 9));
        padFace.holes.push(roundedRectPath(cx, portY, 48, 30, 9));
      } else {
        face.holes.push(roundedRectPath(cx, portY, 36, 26, 10));
        padFace.holes.push(roundedRectPath(cx, portY, 36, 26, 10));
      }
    }

    const upperBandRibs = mainJournalX.map((x) =>
      new BoxGeometry(7, 28, 5).translate(x, headTop - 16, high + side * 2),
    );
    const studBosses = cylinders.flatMap((cylinder) => {
      const cx = cylinderX(cylinder);
      const offsets = side > 0 ? [-31, 31] : [-23, 23];
      return offsets.flatMap((dx) =>
        [-1, 1].map((dy) =>
          new CylinderGeometry(4.5, 5, 5, 12)
            .rotateX(Math.PI / 2)
            .translate(cx + dx, portY + dy * (side > 0 ? 18 : 16), high + side * 4.5),
        ),
      );
    });

    const lower = alongX(outline, blockLength, 0, [], 1);
    const wall = new ExtrudeGeometry(face, {
      depth: 7,
      bevelEnabled: false,
      curveSegments: 16,
    }).translate(0, 0, high - (side > 0 ? 7 : 0));
    const manifoldPad = new ExtrudeGeometry(padFace, {
      depth: 4,
      bevelEnabled: false,
      curveSegments: 16,
    }).translate(0, 0, side > 0 ? high : high - 4);
    const upperLip = new BoxGeometry(blockLength - 8, 8, 5).translate(
      0,
      headTop - 4,
      high + side * 2,
    );

    return merge(lower, wall, manifoldPad, upperLip, ...upperBandRibs, ...studBosses);
  });

  const frontTimingChest = (() => {
    const startX = -blockLength / 2;
    const endX = startX - timingExtend;
    const chestHalfZ = headWidth / 2;
    const sideWalls = [-1, 1].map((side) => {
      const stations: ReadonlyArray<readonly [x: number, halfLow: number, halfHigh: number]> = [
        [endX + 2, 58, 82],
        [endX + 12, 62, 88],
        [startX, upperWidth / 2 + 2, chestHalfZ],
      ];
      const rings: Array<Array<Point3>> = stations.map(([x, lowZ, highZ]) => [
        [x, base, side * (lowZ - 8)],
        [x, base, side * lowZ],
        [x, base + 34, side * highZ],
        [x, headTop, side * highZ],
        [x, headTop, side * (highZ - 8)],
        [x, base + 36, side * (highZ - 8)],
      ]);
      return loftRings(side > 0 ? rings : rings.map((r) => [...r].reverse()), true, true);
    });

    const frontFaceOutline: ReadonlyArray<Point> = [
      [base, -58],
      [base + 34, -82],
      [headTop, -82],
      [headTop, 82],
      [base + 34, 82],
      [base, 58],
    ];
    const vanosOpening: ReadonlyArray<Point> = [
      [headTop - 42, exhaustBank.cam.z - 22],
      [headTop - 4, exhaustBank.cam.z - 22],
      [headTop - 4, intakeBank.cam.z + 22],
      [headTop - 42, intakeBank.cam.z + 22],
    ];
    const statOpening = arc([base + 24, 14], 18, 0, Math.PI * 2, 20);
    const frontFace = alongX(frontFaceOutline, 8, endX + 4, [vanosOpening, statOpening], 1);
    const statPad = new RoundedBoxGeometry(10, 44, 58, 2, 4).translate(endX + 2, base + 24, 14);
    const topRim = frame(
      blockLength + timingExtend,
      headWidth,
      8,
      16,
      7,
      headTop - 7,
      -timingExtend / 2,
    );
    return merge(...sideWalls, frontFace, statPad, topRim);
  })();

  const rearEndPlate = new BoxGeometry(8, headTop - base - 5, headWidth - 14).translate(
    blockLength / 2 - 4,
    (headTop + base + 5) / 2,
    0,
  );

  add("head", merge(...flare, frontTimingChest, rearEndPlate), alloy);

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
  add("oil-pan", frame(blockLength + 4, skirtWidth + 4, 17, 15, 9, top - 9), alloy);

  const gasket = add(
    "oil-pan",
    frame(blockLength - 4, skirtWidth - 4, 11, 14, 2.4, top),
    finishes.finish("oil-pan", "gasket"),
  );

  const shallow = -114;
  const deep = -185;
  const half = blockLength / 2 - 6;

  const panStations: ReadonlyArray<
    readonly [x: number, floorY: number, bottomZ: number, topZ: number]
  > = [
    [-half, top - 18, 48, 84],
    [-half + 12, shallow + 8, 56, 88],
    [-half + 28, shallow, 60, 89],
    [-120, shallow, 60, 89],
    [16, shallow, 62, 89],
    [42, shallow - 6, 66, 89],
    [62, -138, 70, 89],
    [80, -168, 72, 89],
    [102, deep, 70, 89],
    [176, deep, 68, 89],
    [244, deep + 4, 64, 89],
    [266, deep + 22, 58, 88],
    [half, top - 24, 52, 86],
  ];

  const panRing = (x: number, floorY: number, bottomZ: number, topZ: number): Array<Point3> => {
    const pts: Array<Point3> = [];
    const midY = (top - 8 + floorY) * 0.5;
    const segments = 16;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const angle = t * Math.PI;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      const z = Math.sign(c) * Math.abs(c) ** 0.72 * (bottomZ + (topZ - bottomZ) * (1 - s));
      const y = top - 8 - s ** 0.78 * (top - 8 - floorY);
      pts.push([x, y, z]);
    }
    pts.push(
      [x, top - 8, -(topZ - 6)],
      [x, midY * 0.35 + (top - 8) * 0.65, 0],
      [x, top - 8, topZ - 6],
    );
    return pts;
  };

  const panShell = loftRings(
    panStations.map(([x, fy, bz, tz]) => panRing(x, fy, bz, tz)),
    true,
    true,
  );

  const flangeBolts = Array.from({ length: 11 }, (_, index) => {
    const x = -half + 12 + (index / 10) * (blockLength - 36);
    return [-1, 1].map((side) =>
      new CylinderGeometry(7.5, 9, 10, 12).translate(x, top - 5, side * 98),
    );
  }).flat();

  const shallowRibs = [-22, 22].map((z) =>
    new RoundedBoxGeometry(270, 6, 5, 1, 1.5).translate(-120, shallow - 2, z),
  );
  const bowlSideRibs = [-1, 1].flatMap((side) =>
    [112, 152, 192, 232].map((x) => {
      const before = [...panStations].reverse().find(([stationX]) => stationX <= x);
      const after = panStations.find(([stationX]) => stationX >= x);
      if (!before || !after) {
        throw new Error("Oil-pan rib lies outside the casting stations");
      }
      const fraction = before[0] === after[0] ? 0 : (x - before[0]) / (after[0] - before[0]);
      const interpolate = (from: number, to: number) => from + (to - from) * fraction;
      const ring = panRing(
        x,
        interpolate(before[1], after[1]),
        interpolate(before[2], after[2]),
        interpolate(before[3], after[3]),
      );
      const surface = side > 0 ? ring.slice(1, 8) : ring.slice(9, 16);
      const outline: ReadonlyArray<Point> = [
        ...surface.map(([, y, z]): Point => [y + 1, z - side]),
        ...[...surface].reverse().map(([, y, z]): Point => [y - 3, z + side * 3]),
      ];
      return alongX(outline, 5, x, [], 0.35);
    }),
  );
  const drainBoss = new CylinderGeometry(13.5, 15.5, 12, 18)
    .rotateX(Math.PI / 2)
    .translate(186, deep + 24, -76);
  const dipstickBoss = new CylinderGeometry(11.5, 13.5, 14, 16)
    .rotateX(Math.PI / 2)
    .translate(14, top - 16, 88);
  const sensorFlange = merge(
    new CylinderGeometry(28, 30, 6, 28).translate(178, deep - 3, 0),
    ...[0, 1, 2].map((i) => {
      const a = (i / 3) * Math.PI * 2;
      return new CylinderGeometry(3.5, 3.5, 10, 10).translate(
        178 + Math.cos(a) * 23,
        deep - 6,
        Math.sin(a) * 23,
      );
    }),
  );

  add(
    "oil-pan",
    merge(panShell, ...flangeBolts, ...shallowRibs, drainBoss, dipstickBoss, sensorFlange),
    alloy,
  ).name = "Oil pan casting";
  add("oil-pan", merge(...bowlSideRibs), alloy).name = "Oil pan cast side ribs";
  add(
    "oil-pan",
    new CylinderGeometry(9.5, 9.5, 10, 6).rotateX(Math.PI / 2).translate(186, deep + 24, -84),
    finishes.finish("oil-pan", "dark"),
  );
  return { gasket, gasketLift: panGasketLift };
}

export function buildCover(assembly: Assembly) {
  const { finishes, add } = assembly;
  const plastic = finishes.finish("valve-cover", "plastic", true);
  const rim = headTop + 3.5;
  const seals = buildCoverGasket(assembly);

  const outerLength = blockLength + timingExtend;
  const outerCentreX = -timingExtend / 2;

  add("valve-cover", frame(outerLength, headWidth, 10, 18, 9, rim, outerCentreX), plastic);

  const buildBankLoft = (z0: number, z1: number, peak: number, power: number) => {
    const stations: ReadonlyArray<readonly [x: number, scaleY: number, inset: number]> = [
      [-264, 1.0, 0],
      [-210, 1.0, 0],
      [0, 1.0, 0],
      [230, 1.0, 0],
      [262, 0.94, 3],
      [276, 0.74, 8],
      [284, 0.36, 15],
    ];
    const rings: Array<Array<Point3>> = stations.map(([x, sy, inset]) => {
      const arch = sampleArchRing(
        z0 + inset * 0.4,
        z1 - inset * 0.6,
        rim + 6,
        rim + 6 + (peak - 6) * sy,
        power,
        16,
      );
      return arch.map(([y, z]) => [x, y, z]);
    });
    return loftRings(rings, true, true);
  };

  const intakeBankShell = buildBankLoft(18, headWidth / 2 - 1, 56, 0.62);
  const exhaustBankShell = buildBankLoft(-(headWidth / 2 - 1), -18, 53, 0.88);

  const valley = roundedRectangle(blockLength - 18, 42, 6, 9);
  add("valve-cover", plate(valley, boreHoles(13), 5, rim + 10), plastic);

  const vanosStations: ReadonlyArray<
    readonly [x: number, peakY: number, halfZ: number, power: number]
  > = [
    [-332, rim + 42, 72, 0.78],
    [-326, rim + 54, 83, 0.72],
    [-318, rim + 61, 89, 0.68],
    [-306, rim + 64, 91, 0.66],
    [-292, rim + 64, 92, 0.65],
    [-276, rim + 60, 92, 0.65],
    [-258, rim + 56, 92, 0.65],
  ];
  const vanosDome = loftRings(
    vanosStations.map(([x, peakY, halfZ, power]) =>
      sampleArchRing(-halfZ, halfZ, rim + 6, peakY, power, 20).map(([y, z]) => [x, y, z]),
    ),
    true,
    true,
  );

  const fillerX = -178;
  const fillerZ = 56;
  const fillerNeck = new CylinderGeometry(22, 26, 12, 24).translate(fillerX, rim + 56, fillerZ);
  const fillerCap = merge(
    new RoundedBoxGeometry(44, 15, 46, 3, 8).translate(fillerX, rim + 67, fillerZ),
    new RoundedBoxGeometry(32, 4.5, 11, 2, 2).translate(fillerX, rim + 76, fillerZ),
  );

  const breatherPort = new CylinderGeometry(10, 11.5, 34, 18)
    .rotateZ(Math.PI / 2)
    .rotateY(-0.55)
    .rotateZ(-0.22)
    .translate(-blockLength / 2 + 8, rim + 26, headWidth / 2 - 4);

  add(
    "valve-cover",
    merge(intakeBankShell, exhaustBankShell, vanosDome, fillerNeck, fillerCap, breatherPort),
    plastic,
  );

  coverDetails(assembly);
  return {
    ...seals,
    gasketLift: coverGasketLift,
  };
}
