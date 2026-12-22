import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three";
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
  const brass = finishes.finish("cooling", "brass");
  const coolant = finishes.finish("cooling", "coolant", "Unfocused");
  const gasket = finishes.finish("cooling", "gasket");

  const root = group("cooling");
  const pumpX = -blockLength / 2 - 44;
  const pumpY = 148;
  const statY = 244;
  const statZ = 18;
  const radX = -blockLength / 2 - 225;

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
    new TorusGeometry(34, 2.6, 8, 36).rotateY(Math.PI / 2).translate(pumpX + 10, pumpY, 0),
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
      rodAlongX(54, 14, -42, 0, 0),
      rodAlongX(20, 18, -52, 0, 0),
    ),
    plasticSolid,
    rotor,
  );
  add("cooling", rodAlongX(14, 10, -58, 0, 0), steel, rotor);

  add(
    "cooling",
    merge(
      new BoxGeometry(36, 48, 56).translate(pumpX - 6, statY, statZ),
      rodAlongX(17, 30, pumpX - 30, statY + 10, statZ + 12),
      rodAlongX(17, 30, pumpX - 30, statY - 12, statZ - 10),
    ),
    plasticSolid,
    statGroup,
  );
  const statGasket = add(
    "cooling",
    new TorusGeometry(24, 2.2, 8, 32).rotateY(Math.PI / 2).translate(pumpX + 13, statY, statZ),
    gasket,
    statGroup,
  );

  add("cooling", new BoxGeometry(28, 290, 290).translate(radX, 130, 0), alloy, radGroup);
  add(
    "cooling",
    merge(
      new BoxGeometry(36, 304, 26).translate(radX, 130, -152),
      new BoxGeometry(36, 304, 26).translate(radX, 130, 152),
      new BoxGeometry(32, 18, 330).translate(radX, 278, 0),
      new BoxGeometry(32, 18, 330).translate(radX, -18, 0),
    ),
    plastic,
    radGroup,
  );
  add(
    "cooling",
    merge(
      new BoxGeometry(58, 210, 62).translate(radX + 34, 155, 138),
      new CylinderGeometry(24, 24, 18, 24).translate(radX + 34, 268, 138),
    ),
    plastic,
    radGroup,
  );
  add("cooling", new BoxGeometry(60, 14, 44).translate(radX + 34, 200, 138), coolant, radGroup);

  const upperHose = new CatmullRomCurve3([
    new Vector3(pumpX - 42, statY + 10, statZ + 12),
    new Vector3(pumpX - 96, statY + 16, 70),
    new Vector3(radX + 60, 250, 118),
    new Vector3(radX + 14, 250, 142),
  ]);
  const lowerHose = new CatmullRomCurve3([
    new Vector3(pumpX - 42, statY - 12, statZ - 10),
    new Vector3(pumpX - 96, 95, -55),
    new Vector3(radX + 64, 30, -110),
    new Vector3(radX + 14, 25, -142),
  ]);
  add(
    "cooling",
    merge(
      new TubeGeometry(upperHose, 28, 13, 12, false),
      new TubeGeometry(lowerHose, 28, 13, 12, false),
    ),
    rubber,
    radGroup,
  );

  const rearPipe1 = new CatmullRomCurve3([
    new Vector3(pumpX + 20, 186, 74),
    new Vector3(-110, 184, 78),
    new Vector3(cylinderX(5), 184, 78),
    new Vector3(cylinderX(6) + 18, 188, 66),
  ]);
  const rearPipe2 = new CatmullRomCurve3([
    new Vector3(pumpX + 20, 162, 74),
    new Vector3(-110, 160, 78),
    new Vector3(cylinderX(5), 160, 78),
    new Vector3(cylinderX(6) + 18, 166, 66),
  ]);
  add(
    "cooling",
    merge(
      new TubeGeometry(rearPipe1, 24, 7.5, 10, false),
      new TubeGeometry(rearPipe2, 24, 7.5, 10, false),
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
