import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  TorusGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { cylinderPhase, cylinders } from "../engine";
import type { Assembly } from "./assembly";
import { merge, plate, rodAlongX, roundedRectangle, turned } from "./geometry";
import {
  blockLength,
  cylinderX,
  deckHeight,
  exhaustBank,
  explodedOffset,
  headTop,
  intakeBank,
} from "./layout";

export function buildIgnition({
  finishes,
  add,
  group,
  onTurn,
  onExplode,
  trackDisposal,
}: Assembly) {
  const plastic = finishes.finish("ignition", "plastic");
  const rubber = finishes.finish("ignition", "rubber");
  const steel = finishes.finish("ignition", "steel");
  const ceramic = finishes.finish("ignition", "ceramic");
  const dark = finishes.finish("ignition", "dark");
  const gasket = finishes.finish("ignition", "gasket");
  const copper = finishes.finish("ignition", "copper");

  const root = group("ignition");
  const coilsGroup = new Group();
  const harnessGroup = new Group();
  const plugsGroup = new Group();
  const camSensorsGroup = new Group();
  const blockSensorsGroup = new Group();
  root.add(coilsGroup, harnessGroup, plugsGroup, camSensorsGroup, blockSensorsGroup);

  const base = deckHeight + 1.4;
  const valleyTop = headTop + 18.5;

  const plugMetal = turned(
    [
      [0, base - 3],
      [2.2, base - 3],
      [2.2, base + 3],
      [6.8, base + 3],
      [6.8, base + 23],
      [9.4, base + 23],
      [9.4, base + 31],
      [6.2, base + 31],
      [6.2, base + 33],
      [0, base + 33],
    ],
    18,
  );
  const plugCeramic = turned(
    [
      [0, base + 33],
      [5.4, base + 33],
      [5.4, base + 64],
      [3.4, base + 64],
      [3.4, base + 73],
      [0, base + 73],
    ],
    18,
  );

  add(
    "ignition",
    merge(...cylinders.map((c) => plugMetal.clone().translate(cylinderX(c), 0, 0))),
    steel,
    plugsGroup,
  ).name = "Spark plugs, seated in the cylinder head";
  add(
    "ignition",
    merge(...cylinders.map((c) => plugCeramic.clone().translate(cylinderX(c), 0, 0))),
    ceramic,
    plugsGroup,
  );
  plugMetal.dispose();
  plugCeramic.dispose();

  const sparkGeo = new SphereGeometry(5.5, 14, 10);
  const sparkMat = new MeshBasicMaterial({
    color: "#e8f6ff",
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  trackDisposal(() => {
    sparkGeo.dispose();
    sparkMat.dispose();
  });
  const sparks = cylinders.map((cylinder) => {
    const mesh = new Mesh(sparkGeo, sparkMat);
    mesh.position.set(cylinderX(cylinder), base - 4.5, 0);
    mesh.renderOrder = 3;
    plugsGroup.add(mesh);
    return { cylinder, mesh };
  });

  const boot = turned(
    [
      [5.6, base + 42],
      [8.2, base + 42],
      [8.2, valleyTop - 2],
      [13.5, valleyTop - 2],
      [13.5, valleyTop + 3],
      [5.6, valleyTop + 3],
    ],
    20,
  );
  add(
    "ignition",
    merge(...cylinders.map((c) => boot.clone().translate(cylinderX(c), 0, 0))),
    rubber,
    coilsGroup,
  ).name = "Coil boots, into the plug wells";
  boot.dispose();

  const coilBodies = cylinders.map((c) => {
    const x = cylinderX(c);
    return merge(
      new RoundedBoxGeometry(40, 22, 40, 2, 3).translate(x, valleyTop + 15, 0),
      new RoundedBoxGeometry(21, 13, 14, 2, 2).translate(x, valleyTop + 16, -25),
    );
  });
  add("ignition", merge(...coilBodies), plastic, coilsGroup).name =
    "Ignition coil packs above the plug wells";

  const plates = cylinders.map((c) => {
    const x = cylinderX(c);
    return plate(
      roundedRectangle(64, 60, 8, x),
      [
        { x: x - 24, z: 21, radius: 4 },
        { x: x + 24, z: -21, radius: 4 },
      ],
      3,
      valleyTop + 2,
      0.6,
    );
  });
  add("ignition", merge(...plates), steel, coilsGroup).name = "Early bolted-coil mounting plates";
  const coilBolts = cylinders.flatMap((c) =>
    [-1, 1].map((side) =>
      new CylinderGeometry(4.2, 4.2, 8, 6).translate(
        cylinderX(c) + side * 24,
        valleyTop + 8,
        -side * 21,
      ),
    ),
  );
  add("ignition", merge(...coilBolts), steel, coilsGroup);

  const groundStraps = [1 as const, 6 as const].map((c) =>
    new BoxGeometry(6, 2, 26).translate(cylinderX(c), valleyTop + 12, 33),
  );
  add("ignition", merge(...groundStraps), copper, coilsGroup);

  const loom = merge(
    new BoxGeometry(blockLength - 46, 12, 12).translate(0, valleyTop + 18, -36),
    ...cylinders.map((c) =>
      new BoxGeometry(12, 9, 10).translate(cylinderX(c), valleyTop + 17, -29),
    ),
  );
  add("ignition", loom, dark, harnessGroup).name = "Ignition wiring loom, exhaust side";
  add(
    "ignition",
    new BoxGeometry(7, 2, 23).translate((cylinderX(2) + cylinderX(3)) / 2, valleyTop + 12, -36),
    copper,
    harnessGroup,
  );

  const frontX = -blockLength / 2;
  const camSensor = (y: number, z: number) =>
    merge(
      rodAlongX(8.5, 22, frontX - 6, y, z),
      new BoxGeometry(12, 18, 22).translate(frontX - 18, y, z),
    );
  add(
    "ignition",
    merge(
      camSensor(intakeBank.cam.y - 10, intakeBank.cam.z),
      camSensor(exhaustBank.cam.y - 10, exhaustBank.cam.z),
    ),
    plastic,
    camSensorsGroup,
  );
  add(
    "ignition",
    merge(
      new TorusGeometry(8.5, 1.5, 8, 24)
        .rotateY(Math.PI / 2)
        .translate(frontX - 2, intakeBank.cam.y - 10, intakeBank.cam.z),
      new TorusGeometry(8.5, 1.5, 8, 24)
        .rotateY(Math.PI / 2)
        .translate(frontX - 2, exhaustBank.cam.y - 10, exhaustBank.cam.z),
    ),
    gasket,
    camSensorsGroup,
  );

  const crankSensorX = cylinderX(6) + 22;
  add(
    "ignition",
    merge(
      new CylinderGeometry(8, 8, 28, 20).rotateX(Math.PI / 2).translate(crankSensorX, 8, 66),
      new BoxGeometry(16, 18, 12).translate(crankSensorX, 8, 80),
      ...([2, 5] as const).map((c) =>
        new CylinderGeometry(11, 11, 12, 20).rotateX(Math.PI / 2).translate(cylinderX(c), 146, 68),
      ),
      new BoxGeometry(cylinderX(5) - cylinderX(2), 5, 5).translate(
        (cylinderX(2) + cylinderX(5)) / 2,
        146,
        74,
      ),
    ),
    plastic,
    blockSensorsGroup,
  );
  add(
    "ignition",
    merge(
      ...([2, 5] as const).map((c) =>
        new CylinderGeometry(5.2, 5.2, 16, 6).rotateX(Math.PI / 2).translate(cylinderX(c), 146, 70),
      ),
    ),
    steel,
    blockSensorsGroup,
  );
  add(
    "ignition",
    new TorusGeometry(8.5, 1.5, 8, 24).translate(crankSensorX, 8, 60),
    gasket,
    blockSensorsGroup,
  );

  let currentExplode = 0;
  onTurn((crank) => {
    for (const { cylinder, mesh } of sparks) {
      const phase = cylinderPhase(cylinder, crank);
      mesh.visible = currentExplode < 0.02 && (phase < 18 || phase > 708);
    }
  });

  const [, liftY] = explodedOffset.ignition;
  onExplode((amount) => {
    currentExplode = amount;
    plugsGroup.position.y = (395 - liftY) * amount;
    camSensorsGroup.position.set(-28 * amount, (300 - liftY) * amount, 0);
    blockSensorsGroup.position.set(0, (215 - liftY) * amount, 50 * amount);
  });
  return {
    setAccess: (coilsLift: number, coverLift: number) => {
      coilsGroup.position.y = coilsLift;
      harnessGroup.position.set(0, coverLift * 0.25, -coverLift * 0.7);
      if (coilsLift > 0) {
        sparks.forEach(({ mesh }) => {
          mesh.visible = false;
        });
      }
    },
  };
}
