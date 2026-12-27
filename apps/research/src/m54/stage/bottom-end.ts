import { CylinderGeometry, ExtrudeGeometry, Group, Shape, Vector2 } from "three";
import { cylinders, firingAngle, pinHeight } from "../engine";
import type { Assembly } from "./assembly";
import { alongX, arc, merge, rodAlongX, sprocket, turned } from "./geometry";
import type { Point } from "./geometry";
import { blockLength, chainX, cylinderX, deckHeight, mainJournalX } from "./layout";
import { crankSprocket } from "./chain-path";

const radians = (degrees: number) => (degrees * Math.PI) / 180;
const mainRadius = 30;
const pinRadius = 22.5;
const smallEndRadius = 11;

function webOutline(throwRadius: number): ReadonlyArray<Point> {
  const spread = radians(58);
  return [
    ...arc([throwRadius, 0], pinRadius + 7, -Math.PI / 2, Math.PI / 2),
    ...arc([0, 0], 62, Math.PI - spread, Math.PI + spread, 28),
  ];
}

export function buildCrankshaft({ variant, finishes, add, group, onTurn }: Assembly) {
  const throwRadius = variant.stroke / 2;
  const forged = finishes.finish("crankshaft", "forged");
  const ground = finishes.finish("crankshaft", "steel");
  const dark = finishes.finish("crankshaft", "dark");
  const crank = new Group();
  group("crankshaft").add(crank);

  add("crankshaft", merge(...mainJournalX.map((x) => rodAlongX(mainRadius, 28, x))), ground, crank);

  for (const cylinder of cylinders) {
    const bay = new Group();
    bay.position.x = cylinderX(cylinder);
    bay.rotation.x = -radians(firingAngle(cylinder));
    crank.add(bay);
    const webs = [-1, 1].map((side) => alongX(webOutline(throwRadius), 15, side * 22.5, [], 1.5));
    add("crankshaft", merge(...webs), forged, bay);
    add("crankshaft", rodAlongX(pinRadius, 32, 0, throwRadius), ground, bay);
  }

  const nose = -blockLength / 2;
  add("crankshaft", rodAlongX(20, 74, nose - 34), ground, crank);
  add(
    "crankshaft",
    sprocket(crankSprocket.teeth, crankSprocket.radius, 7, chainX.lower),
    dark,
    crank,
  );
  const damper = turned([
    [22, -14],
    [62, -14],
    [66, -10],
    [66, -4],
    [61, -2],
    [61, 2],
    [66, 4],
    [66, 10],
    [62, 14],
    [30, 14],
    [30, 4],
    [22, 4],
  ]);
  add("crankshaft", damper.rotateZ(Math.PI / 2).translate(nose - 72, 0, 0), dark, crank);
  const flange = alongX(
    arc([0, 0], 44, 0, Math.PI * 2, 48),
    14,
    blockLength / 2 + 8,
    Array.from({ length: 8 }, (_, index) => {
      const angle = (index / 8) * Math.PI * 2;
      return arc([Math.cos(angle) * 32, Math.sin(angle) * 32], 4.5, 0, Math.PI * 2, 14);
    }),
  );
  add("crankshaft", flange, forged, crank);

  onTurn((degrees) => {
    crank.rotation.x = radians(degrees);
  });
}

function rodGeometry(length: number) {
  const bigEnd = arc([0, 0], 34, 0, Math.PI * 2, 48);
  const smallEnd = arc([length, 0], 17, 0, Math.PI * 2, 32);
  const beam: ReadonlyArray<Point> = [
    [20, -24],
    [30, -17],
    [43, -11],
    [length - 35, -7],
    [length - 19, -11],
    [length - 9, -14],
    [length - 9, 14],
    [length - 19, 11],
    [length - 35, 7],
    [43, 11],
    [30, 17],
    [20, 24],
  ];
  const recess: ReadonlyArray<Point> = [
    [36, -9],
    [48, -6],
    [length - 34, -3.5],
    [length - 23, -6],
    [length - 23, 6],
    [length - 34, 3.5],
    [48, 6],
    [36, 9],
  ];
  const capOutline: ReadonlyArray<Point> = [
    ...arc([0, 0], 34, Math.PI / 2, Math.PI * 1.5, 28),
    [-1, -34],
    [-1, -24],
    ...arc([0, 0], 24, Math.PI * 1.5, Math.PI / 2, 24),
    [-1, 34],
  ];
  return merge(
    alongX(bigEnd, 21, 0, [arc([0, 0], pinRadius + 1.5, 0, Math.PI * 2, 40)], 1),
    alongX(capOutline, 22, 0, [], 0.6),
    alongX(smallEnd, 21, 0, [arc([length, 0], smallEndRadius, 0, Math.PI * 2, 28)], 1),
    ...[-1, 1].map((side) => new CylinderGeometry(8, 9, 31, 16).translate(0, -3, side * 28)),
    alongX(beam, 5, 0, [], 1),
    ...[-1, 1].map((side) => alongX(beam, 5, side * 6.5, [recess], 0.7)),
  );
}

export function buildRods({ variant, finishes, add, group, onTurn }: Assembly) {
  const forged = finishes.finish("rods", "forged");
  const bolt = finishes.finish("rods", "dark");
  const shell = finishes.finish("rods", "steel");
  const throwRadius = variant.stroke / 2;

  const body = rodGeometry(variant.rod);
  const bolts = merge(
    ...[-1, 1].map((side) => new CylinderGeometry(5, 5, 7, 6).translate(0, -22, side * 29.5)),
  );
  const shells = alongX(arc([0, 0], pinRadius + 1.6, 0, Math.PI * 2, 40), 22, 0, [
    arc([0, 0], pinRadius + 0.1, 0, Math.PI * 2, 40),
  ]);

  for (const cylinder of cylinders) {
    const rod = new Group();
    rod.position.x = cylinderX(cylinder);
    group("rods").add(rod);
    add("rods", body, forged, rod);
    add("rods", bolts, bolt, rod);
    add("rods", shells, shell, rod);
    onTurn((degrees) => {
      const angle = radians(degrees - firingAngle(cylinder));
      const y = Math.cos(angle) * throwRadius;
      const z = Math.sin(angle) * throwRadius;
      rod.position.y = y;
      rod.position.z = z;
      rod.rotation.x = Math.atan2(-z, pinHeight(variant, cylinder, degrees) - y);
    });
  }
}

export function buildPistons({ variant, finishes, add, group, onTurn }: Assembly) {
  const crown = deckHeight - variant.stroke / 2 - variant.rod;
  const radius = variant.bore / 2 - 0.15;
  const land = radius - 0.4;
  const groove = radius - 3.4;
  const grooves = [crown - 6, crown - 11, crown - 17];
  const profile: Array<readonly [number, number]> = [
    [0, crown - 3],
    [radius * 0.62, crown - 3],
    [radius * 0.72, crown],
    [land, crown],
  ];
  grooves.forEach((y, index) => {
    const depth = index === 2 ? 2.6 : 1.6;
    profile.push(
      [land, y + depth / 2],
      [groove, y + depth / 2],
      [groove, y - depth / 2],
      [land, y - depth / 2],
    );
  });
  profile.push(
    [radius, crown - 20],
    [radius, crown - 23],
    [radius - 4, crown - 23],
    [radius - 5, crown - 9],
    [0, crown - 9],
  );

  const alloy = finishes.finish("pistons", "aluminium");
  const skirtFinish = finishes.finish("pistons", "graphite");
  const steel = finishes.finish("pistons", "steel");
  const dark = finishes.finish("pistons", "dark");

  const head = turned(profile, 64);
  const skirt = merge(
    ...[-1, 1].flatMap((side) => {
      const span = radians(48);
      const middle = (side * Math.PI) / 2;
      const outer = Array.from(
        { length: 17 },
        (_, index) => middle - span + (index / 16) * span * 2,
      );
      const shape = new Shape([
        ...outer.map((angle) => new Vector2(Math.cos(angle) * radius, Math.sin(angle) * radius)),
        ...[...outer]
          .reverse()
          .map(
            (angle) => new Vector2(Math.cos(angle) * (radius - 4), Math.sin(angle) * (radius - 4)),
          ),
      ]);
      const height = variant.id === "B22" ? 49.5 : 47;
      return new ExtrudeGeometry(shape, {
        depth: height - 21,
        bevelEnabled: false,
      })
        .rotateX(-Math.PI / 2)
        .translate(0, crown - height, 0);
    }),
  );
  const bosses = merge(
    ...[-1, 1].map((side) =>
      alongX(arc([0, 0], 16, 0, Math.PI * 2, 32), 13, side * 19, [
        arc([0, 0], smallEndRadius, 0, Math.PI * 2, 24),
      ]),
    ),
  );
  const bridges = merge(
    ...[-1, 1].map((side) =>
      alongX(
        [
          [crown - 22, -27],
          [crown - 8, -28],
          [crown - 8, 28],
          [crown - 22, 27],
          [-17, 15],
          [-17, -15],
        ],
        4,
        side * 28,
        [
          arc([crown - 17, -19], 6, 0, Math.PI * 2, 20),
          arc([crown - 17, 19], 6, 0, Math.PI * 2, 20),
          arc([0, 0], 11, 0, Math.PI * 2, 28),
        ],
        0.6,
      ),
    ),
  );
  const pin = alongX(
    arc([0, 0], smallEndRadius, 0, Math.PI * 2, 32),
    variant.id === "B22" ? 51 : 60,
    0,
    [arc([0, 0], 6.5, 0, Math.PI * 2, 24)],
  );
  const ring = (y: number, height: number) =>
    turned(
      [
        [groove + 0.6, y - height / 2],
        [radius + 0.45, y - height / 2],
        [radius + 0.45, y + height / 2],
        [groove + 0.6, y + height / 2],
        [groove + 0.6, y - height / 2],
      ],
      64,
    );
  const ringHeights = variant.id === "B22" ? [1.2, 1.5] : [1.3, 1.3];
  const compressionRings = merge(
    ...grooves.slice(0, 2).map((y, index) => ring(y, ringHeights[index] ?? 1.3)),
  );
  const oilRing = ring(crown - 17, variant.id === "B22" ? 2 : 2.2);

  for (const cylinder of cylinders) {
    const piston = new Group();
    piston.position.x = cylinderX(cylinder);
    group("pistons").add(piston);
    add("pistons", head, alloy, piston);
    add("pistons", bridges, alloy, piston);
    add("pistons", bosses, alloy, piston);
    add("pistons", skirt, skirtFinish, piston);
    add("pistons", pin, steel, piston);
    add("pistons", compressionRings, steel, piston);
    add("pistons", oilRing, dark, piston);
    onTurn((degrees) => {
      piston.position.y = pinHeight(variant, cylinder, degrees);
    });
  }
}
