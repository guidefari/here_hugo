import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Assembly } from "./assembly";
import { alongX, arc, loftRings, merge, rodAlongX } from "./geometry";
import type { Point, Point3 } from "./geometry";
import { blockLength, deckHeight, explodedOffset } from "./layout";

const radians = (degrees: number) => (degrees * Math.PI) / 180;

type BeltPulley = {
  readonly y: number;
  readonly z: number;
  readonly r: number;
  readonly dir: 1 | -1;
};

function tangentAngles(from: BeltPulley, to: BeltPulley) {
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const dist = Math.hypot(dy, dz);
  const base = Math.atan2(dz, dy);
  if (from.dir === to.dir) {
    const ratio = Math.max(-0.99, Math.min(0.99, (from.r - to.r) / dist));
    const offset = Math.acos(ratio) * from.dir;
    const angle = base - offset;
    return { leave: angle, enter: angle };
  }
  const ratio = Math.max(-0.99, Math.min(0.99, (from.r + to.r) / dist));
  const offset = Math.acos(ratio) * from.dir;
  const leave = base - offset;
  return { leave, enter: leave + Math.PI };
}

function wrapPoints(
  pulley: BeltPulley,
  startAngle: number,
  endAngle: number,
  steps = 8,
): ReadonlyArray<readonly [number, number]> {
  let delta = endAngle - startAngle;
  if (pulley.dir > 0) {
    while (delta <= 0) {
      delta += Math.PI * 2;
    }
    while (delta > Math.PI * 2) {
      delta -= Math.PI * 2;
    }
  } else {
    while (delta >= 0) {
      delta -= Math.PI * 2;
    }
    while (delta < -Math.PI * 2) {
      delta += Math.PI * 2;
    }
  }
  const count = Math.max(2, Math.round((Math.abs(delta) / Math.PI) * steps));
  return Array.from({ length: count + 1 }, (_, i) => {
    const a = startAngle + (delta * i) / count;
    return [pulley.y + Math.cos(a) * pulley.r, pulley.z + Math.sin(a) * pulley.r];
  });
}

function beltFromPulleys(x: number, pulleys: ReadonlyArray<BeltPulley>, radius: number) {
  const spans = pulleys.flatMap((pulley, i) => {
    const next = pulleys[(i + 1) % pulleys.length];
    return next ? [tangentAngles(pulley, next)] : [];
  });
  const pts: Array<Vector3> = [];
  for (let i = 0; i < pulleys.length; i++) {
    const pulley = pulleys[i];
    const prev = spans[(i - 1 + spans.length) % spans.length];
    const curr = spans[i];
    if (!pulley || !prev || !curr) {
      continue;
    }
    for (const [y, z] of wrapPoints(pulley, prev.enter, curr.leave)) {
      pts.push(new Vector3(x, y, z));
    }
  }
  const curve = new CatmullRomCurve3(pts, true, "centripetal", 0.2);
  return new TubeGeometry(curve, 96, radius, 8, true);
}

export function buildFrontEnd({ finishes, add, group, onTurn, onExplode }: Assembly) {
  const alloy = finishes.finish("front-end", "aluminium", "Unfocused");
  const dark = finishes.finish("front-end", "dark", "Unfocused");
  const plastic = finishes.finish("front-end", "plastic", "Unfocused");
  const steel = finishes.finish("front-end", "steel", "Unfocused");
  const rubber = finishes.finish("front-end", "rubber", "Unfocused");
  const gasket = finishes.finish("front-end", "gasket", "Unfocused");

  const root = group("front-end");
  const coverX = -blockLength / 2 - 36;
  const mainBeltX = -blockLength / 2 - 84;
  const acBeltX = -blockLength / 2 - 64;

  const coverOutline: ReadonlyArray<Point> = [
    [-58, -86],
    [40, -86],
    [deckHeight + 2, -58],
    [deckHeight + 2, 58],
    [40, 86],
    [-58, 86],
  ];
  const gasketOutline: ReadonlyArray<Point> = [
    [-56, -84],
    [40, -84],
    [deckHeight, -56],
    [deckHeight, 56],
    [40, 84],
    [-56, 84],
  ];
  const crankHole = arc([0, 0], 31, 0, Math.PI * 2, 28);
  const pumpHole = arc([148, 0], 34, 0, Math.PI * 2, 28);

  const coverGasket = add(
    "front-end",
    alongX(gasketOutline, 2.2, coverX + 10, [crankHole, pumpHole]),
    gasket,
    root,
  );

  const coverBosses = [
    [-46, -86],
    [34, -86],
    [118, -74],
    [194, -56],
    [-46, 86],
    [34, 86],
    [118, 74],
    [194, 56],
  ].map(([y, z]) => rodAlongX(6.5, 18, coverX, y, z));
  const timingCaseSideWalls = [-1, 1].map((side) => {
    const stations: ReadonlyArray<readonly [x: number, lowZ: number, topZ: number]> = [
      [coverX + 2, 86, 58],
      [coverX + 16, 91, 62],
      [-blockLength / 2, 94, 64],
    ];
    const rings: Array<Array<Point3>> = stations.map(([x, lowZ, topZ]) => [
      [x, -58, side * lowZ],
      [x, 40, side * lowZ],
      [x, deckHeight + 2, side * topZ],
      [x, deckHeight + 2, side * (topZ - 8)],
      [x, 38, side * (lowZ - 8)],
      [x, -58, side * (lowZ - 8)],
    ]);
    return loftRings(side > 0 ? rings : rings.map((r) => [...r].reverse()), true, true);
  });

  add(
    "front-end",
    merge(
      alongX(coverOutline, 16, coverX, [crankHole, pumpHole], 1.5),
      ...timingCaseSideWalls,
      ...coverBosses,
    ),
    alloy,
    root,
  );
  add(
    "front-end",
    new TorusGeometry(28, 3.2, 10, 32).rotateY(Math.PI / 2).translate(coverX - 6, 0, 0),
    gasket,
    root,
  );

  const altX = -268;
  const altY = 66;
  const altZ = 144;
  const altFrontBell = rodAlongX(43, 34, altX - 28, altY, altZ);
  const altRearBell = rodAlongX(43, 32, altX + 20, altY, altZ);
  const altCoolingRibs = Array.from({ length: 8 }, (_, index) => {
    const angle = (index / 8) * Math.PI * 2;
    return new BoxGeometry(36, 5, 6)
      .rotateX(angle)
      .translate(altX - 28, altY + Math.cos(angle) * 42, altZ + Math.sin(angle) * 42);
  });
  const altMountEars = merge(
    new BoxGeometry(16, 20, 36).translate(altX - 24, altY + 34, altZ - 34),
    new BoxGeometry(16, 20, 36).translate(altX + 26, altY + 34, altZ - 34),
  );
  const altMesh = add(
    "front-end",
    merge(altFrontBell, altRearBell, ...altCoolingRibs, altMountEars),
    alloy,
    root,
  );
  altMesh.name = "Alternator, below oil filter housing";
  add(
    "front-end",
    merge(
      rodAlongX(40, 22, altX - 4, altY, altZ),
      rodAlongX(42, 14, altX + 42, altY, altZ),
      new RoundedBoxGeometry(16, 26, 22, 2, 3).translate(altX + 48, altY + 12, altZ + 22),
    ),
    plastic,
    root,
  );

  const psX = -278;
  const psY = -36;
  const psZ = 136;
  add(
    "front-end",
    merge(
      rodAlongX(30, 68, psX, psY, psZ),
      new BoxGeometry(52, 24, 42).translate(psX + 4, psY + 16, psZ - 32),
      new CylinderGeometry(10, 10, 22, 14).translate(psX + 12, psY + 34, psZ),
    ),
    dark,
    root,
  );

  const acX = -264;
  const acY = -18;
  const acZ = -134;
  const acRibs = Array.from({ length: 6 }, (_, index) => {
    const angle = (index / 6) * Math.PI * 2;
    return new BoxGeometry(92, 5, 5)
      .rotateX(angle)
      .translate(acX, acY + Math.cos(angle) * 44, acZ + Math.sin(angle) * 44);
  });
  add(
    "front-end",
    merge(
      rodAlongX(44, 104, acX, acY, acZ),
      ...acRibs,
      new BoxGeometry(78, 24, 34).translate(acX + 4, acY + 18, acZ + 38),
      new RoundedBoxGeometry(28, 22, 30, 2, 3).translate(acX + 36, acY + 42, acZ - 8),
    ),
    alloy,
    root,
  );

  const pulleys: Array<{ readonly node: Group; readonly ratio: number }> = [];
  const addPulley = (x: number, y: number, z: number, radius: number, ratio: number) => {
    const node = new Group();
    node.position.set(x, y, z);
    root.add(node);
    add(
      "front-end",
      merge(
        rodAlongX(radius, 14, 0, 0, 0),
        new BoxGeometry(16, radius * 1.55, 4.5),
        new BoxGeometry(16, 4.5, radius * 1.55),
      ),
      dark,
      node,
    );
    add("front-end", rodAlongX(9.5, 18, 0, 0, 0), steel, node);
    pulleys.push({ node, ratio });
  };

  const altPulleyR = 26;
  const psPulleyR = 46;
  const idlerY = 114;
  const idlerZ = 84;
  const idlerR = 20;
  const tensionerY = 26;
  const tensionerZ = 92;
  const tensionerR = 20;
  const acPulleyR = 45;
  const acTensY = 44;
  const acTensZ = -76;
  const acTensR = 20;

  addPulley(mainBeltX, altY, altZ, altPulleyR, 2.3);
  addPulley(mainBeltX, psY, psZ, psPulleyR, 1.3);
  addPulley(mainBeltX, idlerY, idlerZ, idlerR, -2.8);
  addPulley(mainBeltX, tensionerY, tensionerZ, tensionerR, -2.8);
  addPulley(acBeltX, acY, acZ, acPulleyR, 1.35);
  addPulley(acBeltX, acTensY, acTensZ, acTensR, -2.8);

  const tensionerArm = new BoxGeometry(14, 48, 18)
    .rotateX(0.45)
    .translate(mainBeltX + 16, tensionerY + 18, tensionerZ - 14);
  add("front-end", tensionerArm, alloy, root);

  const mainBelt = beltFromPulleys(
    mainBeltX,
    [
      { y: 0, z: 0, r: 66, dir: -1 },
      { y: psY, z: psZ, r: psPulleyR + 3, dir: -1 },
      { y: tensionerY, z: tensionerZ, r: tensionerR + 3, dir: 1 },
      { y: altY, z: altZ, r: altPulleyR + 3, dir: -1 },
      { y: idlerY, z: idlerZ, r: idlerR + 3, dir: 1 },
      { y: 148, z: 0, r: 54, dir: -1 },
    ],
    3.6,
  );
  const acBelt = beltFromPulleys(
    acBeltX,
    [
      { y: 0, z: 0, r: 64, dir: 1 },
      { y: acY, z: acZ, r: acPulleyR + 3, dir: 1 },
      { y: acTensY, z: acTensZ, r: acTensR + 3, dir: -1 },
    ],
    3.2,
  );
  add("front-end", merge(mainBelt, acBelt), rubber, root);

  onTurn((crank) => {
    for (const { node, ratio } of pulleys) {
      node.rotation.x = radians(crank * ratio);
    }
  });

  const [dx] = explodedOffset["front-end"];
  onExplode((amount) => {
    coverGasket.position.x = -dx * 0.45 * amount;
  });
}
