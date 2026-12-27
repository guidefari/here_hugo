import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { cylinders } from "../engine";
import type { Assembly } from "./assembly";
import { loftRings, merge, rodAlongX, superellipse, sweptOval } from "./geometry";
import type { Point3 } from "./geometry";
import { blockLength, cylinderX, deckHeight, explodedOffset } from "./layout";

function buildOrganicPlenum(portY: number) {
  const unit = superellipse(1, 1, 0.64, 24);
  const centerY = portY - 32;
  const centerZ = 198;
  const halfY = 31;
  const halfZ = 34;

  const stations: ReadonlyArray<readonly [x: number, sy: number, sz: number, dz: number]> = [
    [-246, 0.22, 0.22, -16],
    [-242, 0.56, 0.56, -12],
    [-232, 0.84, 0.84, -6],
    [-214, 0.96, 0.96, -2],
    [-184, 1.0, 1.0, 0],
    [-90, 1.0, 1.0, 0],
    [0, 1.02, 1.02, 1],
    [90, 1.0, 1.0, 0],
    [194, 1.0, 1.0, 0],
    [232, 0.96, 0.96, -2],
    [252, 0.84, 0.84, -6],
    [264, 0.56, 0.56, -12],
    [268, 0.22, 0.22, -16],
  ];

  const rings: Array<Array<Point3>> = stations.map(([x, sy, sz, dz]) =>
    unit.map(([a, b]) => {
      const y = centerY + a * halfY * sy;
      const z = centerZ + dz + b * halfZ * sz;
      return [x, y, z];
    }),
  );

  const seamRings: Array<Array<Point3>> = stations.slice(1, -1).map(([x, , sz, dz]) => {
    const seamUnit = superellipse(1, 1, 0.5, 16);
    return seamUnit.map(([a, b]) => [
      x,
      centerY - 2 + a * 3.5,
      centerZ + dz + b * (halfZ * sz + 4.5),
    ]);
  });

  return merge(loftRings(rings, true, true), loftRings(seamRings, true, true));
}

export function buildIntakeFuel({ finishes, add, group, onExplode }: Assembly) {
  const plastic = finishes.finish("intake-fuel", "plastic", "Unfocused");
  const rubber = finishes.finish("intake-fuel", "rubber", "Unfocused");
  const alloy = finishes.finish("intake-fuel", "aluminium", "Unfocused");
  const steel = finishes.finish("intake-fuel", "steel", "Unfocused");
  const dark = finishes.finish("intake-fuel", "dark", "Unfocused");
  const brass = finishes.finish("intake-fuel", "brass", "Unfocused");
  const gasket = finishes.finish("intake-fuel", "gasket", "Unfocused");

  const root = group("intake-fuel");
  const portY = deckHeight + 61;

  const runnerGaskets = cylinders.map((c) =>
    new TorusGeometry(17.5, 1.8, 8, 24).scale(1.32, 0.85, 1).translate(cylinderX(c), portY, 95.5),
  );
  const gasketMesh = add("intake-fuel", merge(...runnerGaskets), gasket, root);

  const headRail = merge(
    new RoundedBoxGeometry(blockLength - 26, 38, 12, 2, 4).translate(0, portY, 102),
    ...cylinders.map((c) =>
      new CylinderGeometry(9.5, 11.5, 16, 16)
        .rotateX(-0.52)
        .translate(cylinderX(c), portY + 23, 114),
    ),
  );

  const runnerPath: ReadonlyArray<readonly [y: number, z: number]> = [
    [portY, 101],
    [portY + 26, 128],
    [portY + 46, 162],
    [portY + 34, 198],
    [portY + 4, 214],
    [portY - 26, 206],
  ];
  const runners = cylinders.map((c) =>
    sweptOval(
      runnerPath,
      cylinderX(c),
      (t) => 26 + Math.sin(t * Math.PI) * 3 + (t > 0.7 ? (t - 0.7) * 18 : 0),
      (t) => 16 + Math.sin(t * Math.PI) * 3.5 + (t > 0.7 ? (t - 0.7) * 10 : 0),
      0.66,
      18,
      20,
    ),
  );

  const runnerWebs = cylinders
    .slice(0, -1)
    .map((c) =>
      new RoundedBoxGeometry(42, 14, 26, 2, 3).translate(cylinderX(c) + 45.5, portY + 12, 128),
    );

  const plenumBody = buildOrganicPlenum(portY);

  const secondaryBridge = merge(
    new RoundedBoxGeometry(blockLength - 46, 10, 14, 2, 3).translate(0, portY + 24, 138),
    ...cylinders.map((c) =>
      new RoundedBoxGeometry(14, 18, 12, 2, 2).translate(cylinderX(c), portY + 16, 136),
    ),
  );

  const undersideArches = [-108, 96].map((x) =>
    new CylinderGeometry(26, 26, 52, 20).rotateX(Math.PI / 2).translate(x, portY - 64, 192),
  );

  const throttlePad = new RoundedBoxGeometry(70, 64, 16, 2, 5)
    .rotateX(0.32)
    .translate(-14, portY - 72, 192);

  const manifoldMesh = add(
    "intake-fuel",
    merge(
      headRail,
      ...runners,
      ...runnerWebs,
      plenumBody,
      secondaryBridge,
      ...undersideArches,
      throttlePad,
    ),
    plastic,
    root,
  );
  manifoldMesh.name = "Intake manifold (M54B22/B25 7501527 family)";

  const throttleBrass = [-1, 1].flatMap((dx) =>
    [-1, 1].map((dy) =>
      new CylinderGeometry(4.2, 4.2, 6, 12)
        .rotateX(Math.PI / 2 + 0.32)
        .translate(-14 + dx * 25, portY - 72 + dy * 23, 200),
    ),
  );
  add("intake-fuel", merge(...throttleBrass), brass, root);

  const disaX = 24;
  const disaY = portY - 30;
  const disaZ = 236;
  const disaHousing = merge(
    new RoundedBoxGeometry(74, 48, 26, 3, 6).translate(disaX, disaY, disaZ),
    new RoundedBoxGeometry(58, 5, 28, 1, 2).translate(disaX, disaY + 11, disaZ + 2),
    new RoundedBoxGeometry(58, 5, 28, 1, 2).translate(disaX, disaY - 11, disaZ + 2),
    new CylinderGeometry(18, 19.5, 20, 22)
      .rotateX(Math.PI / 2)
      .translate(disaX - 23, disaY - 3, disaZ + 16),
    new RoundedBoxGeometry(16, 16, 14, 1, 2).translate(disaX + 26, disaY + 24, disaZ),
  );
  const disaMesh = add("intake-fuel", disaHousing, dark, root);
  disaMesh.name = "DISA resonance valve, intake plenum side";
  add(
    "intake-fuel",
    new TorusGeometry(21, 1.5, 8, 24).translate(disaX, disaY - 2, 226),
    gasket,
    root,
  );

  const tbX = -14;
  const tbY = portY - 82;
  const tbZ = 212;
  add(
    "intake-fuel",
    merge(
      new CylinderGeometry(32, 32, 34, 28).rotateX(Math.PI / 2 + 0.25).translate(tbX, tbY, tbZ),
      rodAlongX(14.5, 56, tbX, portY - 46, 172),
    ),
    alloy,
    root,
  );
  add(
    "intake-fuel",
    new RoundedBoxGeometry(28, 32, 26, 2, 4).translate(tbX + 32, tbY - 2, tbZ + 4),
    dark,
    root,
  );
  add(
    "intake-fuel",
    new TorusGeometry(31, 1.5, 8, 28).rotateX(0.25).translate(tbX, tbY + 4, tbZ - 15),
    gasket,
    root,
  );

  const bootCurve = new CatmullRomCurve3([
    new Vector3(tbX, tbY - 4, tbZ + 14),
    new Vector3(-36, tbY - 8, 254),
    new Vector3(-86, tbY + 8, 268),
    new Vector3(-136, tbY + 28, 264),
    new Vector3(-164, tbY + 36, 256),
  ]);
  const accordionRibs = [0.48, 0.56, 0.64, 0.72, 0.8].map((t) => {
    const p = bootCurve.getPoint(t);
    const tangent = bootCurve.getTangent(t);
    const ring = new TorusGeometry(29.5, 3, 8, 22);
    ring.lookAt(tangent);
    return ring.translate(p.x, p.y, p.z);
  });
  add(
    "intake-fuel",
    merge(new TubeGeometry(bootCurve, 26, 27, 16, false), ...accordionRibs),
    rubber,
    root,
  );
  add(
    "intake-fuel",
    merge(
      rodAlongX(31, 60, -196, tbY + 38, 254),
      new RoundedBoxGeometry(28, 26, 24, 2, 4).translate(-196, tbY + 68, 254),
      new BoxGeometry(15, 13, 16).translate(-196, tbY + 70, 271),
    ),
    dark,
    root,
  ).name = "Mass air flow (MAF) sensor";

  const railY = portY + 48;
  const railZ = 118;
  const railBar = new RoundedBoxGeometry(blockLength - 46, 13, 14, 2, 2.5).translate(
    0,
    railY,
    railZ,
  );
  const schrader = rodAlongX(5.5, 14, -(blockLength - 46) / 2 - 6, railY, railZ);
  const injectorClips = cylinders.map((c) =>
    new BoxGeometry(12, 10, 12).rotateX(-0.5).translate(cylinderX(c), railY - 7, railZ - 3),
  );
  add("intake-fuel", merge(railBar, schrader, ...injectorClips), steel, root).name =
    "Fuel rail and injectors, intake side";

  const injectorBodies = cylinders.map((c) =>
    merge(
      new CylinderGeometry(6, 5, 34, 14)
        .rotateX(-0.5)
        .translate(cylinderX(c), railY - 19, railZ - 9),
      new BoxGeometry(11, 12, 11).rotateX(-0.5).translate(cylinderX(c), railY - 11, railZ - 2),
    ),
  );
  add("intake-fuel", merge(...injectorBodies), dark, root);
  add(
    "intake-fuel",
    merge(
      ...cylinders.flatMap((c) => [
        new TorusGeometry(5.5, 1.1, 8, 14)
          .rotateX(Math.PI / 2 - 0.5)
          .translate(cylinderX(c), railY - 5, railZ - 2),
        new TorusGeometry(5.5, 1.1, 8, 14)
          .rotateX(Math.PI / 2 - 0.5)
          .translate(cylinderX(c), railY - 30, railZ - 15),
      ]),
    ),
    gasket,
    root,
  );

  const [, dy, dz] = explodedOffset["intake-fuel"];
  onExplode((amount) => {
    gasketMesh.position.set(0, (300 - dy) * 0.5 * amount, -dz * 0.48 * amount);
  });
}
