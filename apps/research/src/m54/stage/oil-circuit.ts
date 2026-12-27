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
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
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

  const filterX = -260;
  const filterY = 166;
  const filterZ = 122;

  const ofhBase = new RoundedBoxGeometry(74, 84, 34, 2, 4).translate(
    filterX + 10,
    filterY - 14,
    82,
  );
  const ofhBowl = new CylinderGeometry(39, 37, 84, 28).translate(filterX, filterY + 2, filterZ);
  const ofhAltBracket = merge(
    new RoundedBoxGeometry(88, 30, 48, 2, 4).translate(-256, 114, 92),
    new BoxGeometry(16, 42, 30).translate(-286, 88, 102),
    new BoxGeometry(16, 42, 30).translate(-226, 88, 102),
  );
  const ofhMesh = add("oil-circuit", merge(ofhBase, ofhBowl, ofhAltBracket), alloy, housingGroup);
  ofhMesh.name = "Oil filter housing, front intake side";

  const capRibs = Array.from({ length: 12 }, (_, index) => {
    const angle = (index / 12) * Math.PI * 2;
    return new BoxGeometry(4, 16, 6)
      .rotateY(-angle)
      .translate(filterX + Math.cos(angle) * 41, filterY + 52, filterZ + Math.sin(angle) * 41);
  });
  const capMesh = add(
    "oil-circuit",
    merge(
      new CylinderGeometry(42, 42, 22, 28).translate(filterX, filterY + 55, filterZ),
      new CylinderGeometry(34, 41, 8, 28).translate(filterX, filterY + 69, filterZ),
      new CylinderGeometry(18, 18, 12, 6).translate(filterX, filterY + 78, filterZ),
      ...capRibs,
    ),
    plastic,
    housingGroup,
  );
  capMesh.name = "Oil filter cap (36 mm hex)";

  add(
    "oil-circuit",
    new TorusGeometry(39.5, 1.5, 8, 28)
      .rotateX(Math.PI / 2)
      .translate(filterX, filterY + 45, filterZ),
    gasketSide,
    housingGroup,
  );
  add(
    "oil-circuit",
    merge(
      new CylinderGeometry(7.5, 7.5, 18, 6)
        .rotateX(Math.PI / 2)
        .translate(filterX + 18, filterY - 26, filterZ + 28),
      new CylinderGeometry(6.5, 6.5, 14, 12)
        .rotateX(Math.PI / 2)
        .translate(filterX - 18, filterY - 26, filterZ + 26),
    ),
    brass,
    housingGroup,
  );
  const housingGasket = add(
    "oil-circuit",
    new BoxGeometry(70, 78, 3).translate(filterX + 10, filterY - 14, 65),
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
    new Vector3(-112, -102, 0),
    new Vector3(40, -104, 0),
    new Vector3(112, -146, 0),
    new Vector3(180, -165, 0),
  ]);
  add(
    "oil-circuit",
    merge(
      new TubeGeometry(pickupCurve, 18, 9.5, 12, false),
      new CylinderGeometry(28, 34, 14, 24).translate(180, -169, 0),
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
