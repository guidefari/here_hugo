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
import { merge, rodAlongX } from "./geometry";
import { blockLength, cylinderX, explodedOffset } from "./layout";

const radians = (degrees: number) => (degrees * Math.PI) / 180;

export function buildCooling({ finishes, add, group, onTurn, onExplode }: Assembly) {
  const alloy = finishes.finish("cooling", "aluminium", "Unfocused");
  const alloySolid = finishes.finish("cooling", "aluminium");
  const plastic = finishes.finish("cooling", "plastic", "Unfocused");
  const plasticSolid = finishes.finish("cooling", "plastic");
  const rubber = finishes.finish("cooling", "rubber", "Unfocused");
  const steel = finishes.finish("cooling", "steel");
  const dark = finishes.finish("cooling", "dark", "Unfocused");
  const brass = finishes.finish("cooling", "brass");
  const coolant = finishes.finish("cooling", "coolant", "Unfocused");
  const gasket = finishes.finish("cooling", "gasket");

  const root = group("cooling");
  const pumpX = -blockLength / 2 - 44;
  const pumpY = 148;
  const statY = 234;
  const statZ = 14;
  const radX = -blockLength / 2 - 246;

  const pumpGroup = new Group();
  const statGroup = new Group();
  const radGroup = new Group();
  const pipesGroup = new Group();
  root.add(pumpGroup, statGroup, radGroup, pipesGroup);

  add(
    "cooling",
    merge(
      rodAlongX(36, 18, pumpX, pumpY, 0),
      rodAlongX(44, 7, pumpX - 6, pumpY, 0),
      rodAlongX(16, 40, pumpX - 24, pumpY, 0),
    ),
    alloySolid,
    pumpGroup,
  );
  const pumpOring = add(
    "cooling",
    new TorusGeometry(34, 2.2, 8, 32).rotateY(Math.PI / 2).translate(pumpX + 10, pumpY, 0),
    gasket,
    pumpGroup,
  );

  const rotor = new Group();
  rotor.position.set(pumpX, pumpY, 0);
  pumpGroup.add(rotor);
  const blades = Array.from({ length: 6 }, (_, index) => {
    const angle = (index / 6) * Math.PI * 2;
    return new BoxGeometry(14, 24, 3)
      .rotateX(angle)
      .translate(22, Math.cos(angle) * 14, Math.sin(angle) * 14);
  });
  add(
    "cooling",
    merge(
      rodAlongX(12, 22, 22, 0, 0),
      ...blades,
      rodAlongX(53, 14, -40, 0, 0),
      rodAlongX(20, 16, -49, 0, 0),
    ),
    plasticSolid,
    rotor,
  );
  add(
    "cooling",
    merge(
      new CylinderGeometry(16, 16, 12, 6).rotateZ(Math.PI / 2).translate(-58, 0, 0),
      rodAlongX(11, 14, -67, 0, 0),
    ),
    steel,
    rotor,
  );

  add(
    "cooling",
    merge(
      new RoundedBoxGeometry(34, 46, 54, 2, 4).translate(pumpX - 4, statY, statZ),
      rodAlongX(15.5, 30, pumpX - 28, statY + 10, statZ + 13),
      rodAlongX(15.5, 30, pumpX - 28, statY - 12, statZ - 11),
      new RoundedBoxGeometry(16, 18, 16, 1, 2).translate(pumpX - 8, statY + 26, statZ - 6),
    ),
    plasticSolid,
    statGroup,
  );
  const statGasket = add(
    "cooling",
    new TorusGeometry(22, 1.8, 8, 28).rotateY(Math.PI / 2).translate(pumpX + 12, statY, statZ),
    gasket,
    statGroup,
  );

  const coreHeight = 282;
  const coreWidth = 372;
  const coreY = 132;
  const finRibs = Array.from({ length: 9 }, (_, index) => {
    const y = coreY - 118 + (index / 8) * 236;
    return new BoxGeometry(28, 3, coreWidth - 6).translate(radX, y, 0);
  });
  add(
    "cooling",
    merge(new BoxGeometry(24, coreHeight, coreWidth).translate(radX, coreY, 0), ...finRibs),
    alloy,
    radGroup,
  );

  const tankX = radX + 26;
  const tankZ = coreWidth / 2 + 6;
  add(
    "cooling",
    merge(
      new RoundedBoxGeometry(36, coreHeight + 16, 28, 2, 3).translate(
        radX,
        coreY,
        -(coreWidth / 2 + 12),
      ),
      new RoundedBoxGeometry(36, coreHeight + 16, 28, 2, 3).translate(
        radX,
        coreY,
        coreWidth / 2 + 12,
      ),
      new BoxGeometry(30, 14, coreWidth + 52).translate(radX, coreY + coreHeight / 2 + 7, 0),
      new BoxGeometry(30, 14, coreWidth + 52).translate(radX, coreY - coreHeight / 2 - 7, 0),
      new RoundedBoxGeometry(58, 198, 60, 2, 6).translate(tankX, 154, tankZ),
      new CylinderGeometry(24, 25, 16, 24).translate(tankX, 260, tankZ),
      new CylinderGeometry(7, 7, 10, 12).translate(tankX - 18, 254, tankZ - 26),
    ),
    plastic,
    radGroup,
  );
  add("cooling", new BoxGeometry(60, 12, 42).translate(tankX, 196, tankZ), coolant, radGroup);

  const upperHose = new CatmullRomCurve3([
    new Vector3(pumpX - 38, statY + 10, statZ + 13),
    new Vector3(pumpX - 96, statY + 14, 72),
    new Vector3(radX + 78, 248, 138),
    new Vector3(radX + 18, 246, coreWidth / 2 + 4),
  ]);
  const lowerHose = new CatmullRomCurve3([
    new Vector3(pumpX - 38, statY - 12, statZ - 11),
    new Vector3(pumpX - 92, 118, -68),
    new Vector3(radX + 86, 36, -138),
    new Vector3(radX + 18, 28, -(coreWidth / 2 + 4)),
  ]);
  add(
    "cooling",
    merge(
      new TubeGeometry(upperHose, 28, 12.5, 12, false),
      new TubeGeometry(lowerHose, 28, 12.5, 12, false),
    ),
    rubber,
    radGroup,
  );
  add(
    "cooling",
    merge(
      rodAlongX(16, 16, pumpX - 38, statY + 10, statZ + 13),
      rodAlongX(16, 16, pumpX - 38, statY - 12, statZ - 11),
      rodAlongX(16, 16, radX + 20, 246, coreWidth / 2 + 4),
      rodAlongX(16, 16, radX + 20, 28, -(coreWidth / 2 + 4)),
    ),
    dark,
    radGroup,
  );

  const rearPipe1 = new CatmullRomCurve3([
    new Vector3(-188, 184, 74),
    new Vector3(-110, 184, 76),
    new Vector3(cylinderX(5), 184, 76),
    new Vector3(cylinderX(6) + 18, 188, 66),
  ]);
  const rearPipe2 = new CatmullRomCurve3([
    new Vector3(-188, 160, 74),
    new Vector3(-110, 160, 76),
    new Vector3(cylinderX(5), 160, 76),
    new Vector3(cylinderX(6) + 18, 166, 66),
  ]);
  add(
    "cooling",
    merge(
      new TubeGeometry(rearPipe1, 22, 7, 10, false),
      new TubeGeometry(rearPipe2, 22, 7, 10, false),
    ),
    plastic,
    pipesGroup,
  );
  add(
    "cooling",
    merge(
      new CylinderGeometry(7, 7, 20, 14).rotateX(Math.PI / 2).translate(cylinderX(6) + 12, 242, 68),
      new CylinderGeometry(10, 10, 8, 6).rotateX(Math.PI / 2).translate(cylinderX(6) + 12, 242, 75),
    ),
    brass,
    pipesGroup,
  );

  onTurn((crank) => {
    rotor.rotation.x = radians(crank * 1.15);
  });

  const [dx] = explodedOffset.cooling;
  onExplode((amount) => {
    pumpGroup.position.set(-dx * 0.45 * amount, 0, 0);
    pumpOring.position.x = 28 * amount;
    statGroup.position.set(-dx * 0.35 * amount, 120 * amount, 0);
    statGasket.position.x = 28 * amount;
    pipesGroup.position.set(-dx * amount, 215 * amount, 75 * amount);
  });
}
