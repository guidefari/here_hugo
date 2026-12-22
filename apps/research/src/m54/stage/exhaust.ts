import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import type { Cylinder } from "../engine";
import type { Assembly } from "./assembly";
import { merge } from "./geometry";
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
  const steel = finishes.finish("exhaust", "steel");
  const dark = finishes.finish("exhaust", "dark");
  const gasket = finishes.finish("exhaust", "gasket");

  const root = group("exhaust");
  const portY = deckHeight + 61;

  const headGaskets = banks.map(({ cylinders: groupCyls }) => {
    const midX = cylinderX(groupCyls[1]);
    return new BoxGeometry(236, 54, 3).translate(midX, portY, -95.5);
  });
  const headGasketMesh = add("exhaust", merge(...headGaskets), gasket, root);

  const bodies = banks.flatMap(({ cylinders: groupCyls, catX }) => {
    const midX = cylinderX(groupCyls[1]);
    const collector = new Vector3(catX - 18, portY - 46, -158);
    const catTop = new Vector3(catX, portY - 70, -162);
    const catBottom = new Vector3(catX + 36, portY - 190, -148);
    const outlet = new Vector3(catX + 52, portY - 224, -142);

    const primaries = groupCyls.map((c) => {
      const x = cylinderX(c);
      const curve = new CatmullRomCurve3([
        new Vector3(x, portY, -98),
        new Vector3(x + (catX - x) * 0.25, portY - 4, -138),
        collector,
      ]);
      return new TubeGeometry(curve, 14, 15.5, 12, false);
    });

    const catLength = catTop.distanceTo(catBottom);
    const catDir = catBottom.clone().sub(catTop).normalize();
    const catPitch = Math.atan2(catDir.x, -catDir.y);
    const catRoll = Math.atan2(catDir.z, -catDir.y);
    const catMid = catTop.clone().add(catBottom).multiplyScalar(0.5);

    const converter = new CylinderGeometry(40, 40, catLength, 24)
      .rotateZ(catPitch)
      .rotateX(-catRoll)
      .translate(catMid.x, catMid.y, catMid.z);

    const tailCurve = new CatmullRomCurve3([collector, catTop, catBottom, outlet]);
    const flange = new BoxGeometry(52, 8, 52).rotateZ(0.25).translate(outlet.x, outlet.y, outlet.z);

    return [
      new BoxGeometry(234, 48, 8).translate(midX, portY, -101),
      ...primaries,
      new TubeGeometry(tailCurve, 18, 22, 12, false),
      converter,
      flange,
    ];
  });
  add("exhaust", merge(...bodies), metal, root);

  const outletSeals = banks.map(({ catX }) =>
    new TorusGeometry(22, 2.2, 8, 24)
      .rotateX(Math.PI / 2)
      .rotateZ(0.25)
      .translate(catX + 54, portY - 228, -142),
  );
  add("exhaust", merge(...outletSeals), gasket, root);

  const sensorsMetal = banks.flatMap(({ catX }) => [
    new CylinderGeometry(7, 7, 26, 12).rotateX(0.35).translate(catX - 18, portY - 26, -164),
    new CylinderGeometry(7, 7, 26, 12).rotateX(-1.1).translate(catX + 44, portY - 200, -162),
  ]);
  const sensorsBoot = banks.flatMap(({ catX }) => [
    new CylinderGeometry(5.5, 5.5, 18, 12).rotateX(0.35).translate(catX - 18, portY - 8, -171),
    new CylinderGeometry(5.5, 5.5, 18, 12).rotateX(-1.1).translate(catX + 44, portY - 208, -178),
  ]);
  add("exhaust", merge(...sensorsMetal), steel, root);
  add("exhaust", merge(...sensorsBoot), dark, root);

  const [, dy, dz] = explodedOffset.exhaust;
  onExplode((amount) => {
    headGasketMesh.position.set(0, (300 - dy) * 0.5 * amount, -dz * 0.48 * amount);
  });
}
