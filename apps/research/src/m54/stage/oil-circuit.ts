import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  Object3D,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import { cylinders } from "../engine";
import type { Assembly } from "./assembly";
import { chainPath, chainPitch } from "./chain-path";
import { merge, rodAlongX, sprocket } from "./geometry";
import { blockLength, cylinderX, explodedOffset } from "./layout";

const radians = (degrees: number) => (degrees * Math.PI) / 180;

export function buildOilCircuit({
  finishes,
  add,
  addInstances,
  group,
  onTurn,
  onExplode,
}: Assembly) {
  const alloy = finishes.finish("oil-circuit", "aluminium", "Unfocused");
  const alloySolid = finishes.finish("oil-circuit", "aluminium");
  const steel = finishes.finish("oil-circuit", "steel");
  const dark = finishes.finish("oil-circuit", "dark");
  const plastic = finishes.finish("oil-circuit", "plastic", "Unfocused");
  const brass = finishes.finish("oil-circuit", "brass", "Unfocused");
  const copper = finishes.finish("oil-circuit", "copper");
  const gasket = finishes.finish("oil-circuit", "gasket");
  const gasketSide = finishes.finish("oil-circuit", "gasket", "Unfocused");

  const root = group("oil-circuit");
  const housingGroup = new Group();
  const pumpGroup = new Group();
  const jetsGroup = new Group();
  root.add(housingGroup, pumpGroup, jetsGroup);

  const filterX = -214;
  const filterY = 122;
  const filterZ = 104;
  add(
    "oil-circuit",
    merge(
      new BoxGeometry(78, 92, 24).translate(filterX, filterY - 12, 74),
      new CylinderGeometry(43, 43, 108, 28).translate(filterX, filterY + 12, filterZ),
    ),
    alloy,
    housingGroup,
  );
  add(
    "oil-circuit",
    merge(
      new CylinderGeometry(45, 45, 22, 28).translate(filterX, filterY + 76, filterZ),
      new CylinderGeometry(19, 19, 12, 6).translate(filterX, filterY + 92, filterZ),
    ),
    plastic,
    housingGroup,
  );
  add(
    "oil-circuit",
    new TorusGeometry(43, 2, 8, 28).rotateX(Math.PI / 2).translate(filterX, filterY + 65, filterZ),
    gasketSide,
    housingGroup,
  );
  add(
    "oil-circuit",
    merge(
      new CylinderGeometry(8, 8, 20, 6)
        .rotateX(Math.PI / 2)
        .translate(filterX + 18, filterY - 38, filterZ + 22),
      new CylinderGeometry(7, 7, 16, 12)
        .rotateX(Math.PI / 2)
        .translate(filterX - 18, filterY - 38, filterZ + 20),
    ),
    brass,
    housingGroup,
  );
  const housingGasket = add(
    "oil-circuit",
    new BoxGeometry(74, 88, 3).translate(filterX, filterY - 12, 61),
    gasketSide,
    housingGroup,
  );

  const pumpX = -215;
  const pumpY = -88;
  const pumpChainX = -blockLength / 2 - 4;
  const pumpRadius = 27.3;
  const crankRadius = 21.2;

  add(
    "oil-circuit",
    merge(
      new BoxGeometry(98, 48, 66).translate(pumpX, pumpY, 0),
      rodAlongX(16, 48, pumpX - 52, pumpY, 0),
    ),
    alloySolid,
    pumpGroup,
  );

  const pumpWheel = new Group();
  pumpWheel.position.set(pumpChainX, pumpY, 0);
  pumpGroup.add(pumpWheel);
  add("oil-circuit", sprocket(18, pumpRadius, 6, 0), dark, pumpWheel);
  add(
    "oil-circuit",
    new CylinderGeometry(9, 9, 8, 6).rotateZ(Math.PI / 2).translate(-6, 0, 0),
    steel,
    pumpWheel,
  );

  const pickupCurve = new CatmullRomCurve3([
    new Vector3(pumpX + 42, pumpY - 12, 0),
    new Vector3(pumpX + 48, -124, 0),
    new Vector3(-168, -142, 0),
  ]);
  add(
    "oil-circuit",
    merge(
      new TubeGeometry(pickupCurve, 18, 9.5, 12, false),
      new CylinderGeometry(28, 34, 14, 24).translate(-156, -146, 0),
    ),
    dark,
    pumpGroup,
  );
  add(
    "oil-circuit",
    new TorusGeometry(10, 1.8, 8, 20).rotateY(Math.PI / 2).translate(pumpX + 44, pumpY - 12, 0),
    gasket,
    pumpGroup,
  );

  const path = chainPath(
    { centre: [0, 0], radius: crankRadius },
    { centre: [pumpY, 0], radius: pumpRadius },
  );
  const count = Math.round(path.length / chainPitch);
  const linkGeo = merge(
    ...[-1, 1].map((side) =>
      new BoxGeometry(1.4, 5.5, chainPitch * 0.92).translate(side * 3.8, 0, 0),
    ),
    new CylinderGeometry(2.3, 2.3, 8, 8).rotateZ(Math.PI / 2),
  );
  const chainMesh = addInstances("oil-circuit", linkGeo, steel, count);
  chainMesh.frustumCulled = false;
  pumpGroup.add(chainMesh);
  const scratch = new Object3D();

  add(
    "oil-circuit",
    merge(
      ...cylinders.map((c) =>
        merge(
          new CylinderGeometry(4.5, 4.5, 10, 10).translate(cylinderX(c) + 18, 42, -26),
          new CylinderGeometry(2, 2, 26, 8).rotateX(0.3).translate(cylinderX(c) + 14, 54, -22),
        ),
      ),
    ),
    copper,
    jetsGroup,
  );

  onTurn((crank) => {
    pumpWheel.rotation.x = radians(crank * (crankRadius / pumpRadius));
    const travelled = radians(crank) * crankRadius;
    for (let index = 0; index < count; index += 1) {
      const { y, z, angle } = path.at(travelled + (index / count) * path.length);
      scratch.position.set(pumpChainX, y, z);
      scratch.rotation.set(angle, 0, 0);
      scratch.updateMatrix();
      chainMesh.setMatrixAt(index, scratch.matrix);
    }
    chainMesh.instanceMatrix.needsUpdate = true;
    chainMesh.computeBoundingSphere();
  });

  const [, dy, dz] = explodedOffset["oil-circuit"];
  onExplode((amount) => {
    housingGasket.position.set(0, 0, -dz * 0.45 * amount);
    pumpGroup.position.set(0, (-85 - dy) * amount, -dz * amount);
    jetsGroup.position.set(0, (215 - dy) * amount, -dz * amount);
  });
}
