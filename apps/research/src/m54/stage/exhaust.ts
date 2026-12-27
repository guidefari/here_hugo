import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Cylinder } from "../engine";
import type { Assembly } from "./assembly";
import { merge, turned } from "./geometry";
import { cylinderX, deckHeight, explodedOffset } from "./layout";

const banks: ReadonlyArray<{
  readonly cylinders: readonly [Cylinder, Cylinder, Cylinder];
  readonly catX: number;
}> = [
  { cylinders: [1, 2, 3], catX: cylinderX(2) + 28 },
  { cylinders: [4, 5, 6], catX: cylinderX(5) + 28 },
];

export function buildExhaust({ finishes, add, group, onExplode }: Assembly) {
  const metal = finishes.finish("exhaust", "exhaust");
  const alloy = finishes.finish("exhaust", "aluminium");
  const steel = finishes.finish("exhaust", "steel");
  const dark = finishes.finish("exhaust", "dark");
  const gasket = finishes.finish("exhaust", "gasket");

  const root = group("exhaust");
  const portY = deckHeight + 61;

  const headGaskets = banks.map(({ cylinders: groupCyls }) => {
    const midX = cylinderX(groupCyls[1]);
    return new BoxGeometry(230, 44, 2.5).translate(midX, portY, -95.5);
  });
  const headGasketMesh = add("exhaust", merge(...headGaskets), gasket, root);

  const heatShields = banks.map(({ cylinders: groupCyls }) => {
    const midX = cylinderX(groupCyls[1]);
    return new RoundedBoxGeometry(236, 48, 2.5, 1, 1).translate(midX, portY + 4, -97.5);
  });
  add("exhaust", merge(...heatShields), alloy, root);

  const bodies = banks.flatMap(({ cylinders: groupCyls, catX }) => {
    const collector = new Vector3(catX - 16, portY - 48, -154);
    const catTop = new Vector3(catX - 2, portY - 68, -158);
    const catBottom = new Vector3(catX + 34, portY - 196, -144);
    const outlet = new Vector3(catX + 48, portY - 224, -138);

    const portFlanges = groupCyls.map((c) =>
      new RoundedBoxGeometry(58, 42, 8, 2, 4).translate(cylinderX(c), portY, -101),
    );
    const flangeWeb = new BoxGeometry(212, 24, 6).translate(cylinderX(groupCyls[1]), portY, -101);

    const primaries = groupCyls.map((c) => {
      const x = cylinderX(c);
      const curve = new CatmullRomCurve3([
        new Vector3(x, portY, -102),
        new Vector3(x + (catX - x) * 0.28, portY - 6, -138),
        collector,
      ]);
      return new TubeGeometry(curve, 14, 15, 12, false);
    });

    const catLength = catTop.distanceTo(catBottom);
    const halfCat = catLength / 2;
    const catDir = catBottom.clone().sub(catTop).normalize();
    const catPitch = Math.atan2(catDir.x, -catDir.y);
    const catRoll = Math.atan2(catDir.z, -catDir.y);
    const catMid = catTop.clone().add(catBottom).multiplyScalar(0.5);

    const converter = turned(
      [
        [20, -halfCat],
        [23, -halfCat + 4],
        [41, -halfCat + 24],
        [41, -2],
        [43, 0],
        [41, 2],
        [41, halfCat - 24],
        [25, halfCat - 4],
        [22, halfCat],
      ],
      24,
    )
      .rotateZ(catPitch)
      .rotateX(-catRoll)
      .translate(catMid.x, catMid.y, catMid.z);

    const tailCurve = new CatmullRomCurve3([collector, catTop, catBottom, outlet]);
    const flange = new RoundedBoxGeometry(56, 8, 48, 2, 4)
      .rotateZ(0.25)
      .translate(outlet.x, outlet.y, outlet.z);

    return [
      ...portFlanges,
      flangeWeb,
      ...primaries,
      new TubeGeometry(tailCurve, 16, 21, 12, false),
      converter,
      flange,
    ];
  });
  add("exhaust", merge(...bodies), metal, root);

  const outletSeals = banks.map(({ catX }) =>
    new TorusGeometry(21, 2, 8, 24)
      .rotateX(Math.PI / 2)
      .rotateZ(0.25)
      .translate(catX + 50, portY - 228, -138),
  );
  add("exhaust", merge(...outletSeals), gasket, root);

  const sensorsMetal = banks.flatMap(({ catX }) => [
    merge(
      new CylinderGeometry(7, 7, 24, 12).rotateX(0.35).translate(catX - 16, portY - 28, -160),
      new CylinderGeometry(10, 10, 6, 6).rotateX(0.35).translate(catX - 16, portY - 36, -157),
    ),
    merge(
      new CylinderGeometry(7, 7, 24, 12).rotateX(-1.1).translate(catX + 42, portY - 202, -158),
      new CylinderGeometry(10, 10, 6, 6).rotateX(-1.1).translate(catX + 42, portY - 199, -150),
    ),
  ]);
  const sensorsBoot = banks.flatMap(({ catX }) => [
    new CylinderGeometry(5.5, 5.5, 18, 12).rotateX(0.35).translate(catX - 16, portY - 10, -167),
    new CylinderGeometry(5.5, 5.5, 18, 12).rotateX(-1.1).translate(catX + 42, portY - 210, -174),
  ]);
  add("exhaust", merge(...sensorsMetal), steel, root);
  add("exhaust", merge(...sensorsBoot), dark, root);

  const [, dy, dz] = explodedOffset.exhaust;
  onExplode((amount) => {
    headGasketMesh.position.set(0, (300 - dy) * 0.5 * amount, -dz * 0.48 * amount);
  });
}
