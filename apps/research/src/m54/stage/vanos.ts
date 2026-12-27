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
import { alongX, arc, merge, rodAlongX } from "./geometry";
import type { Point } from "./geometry";
import { blockLength, exhaustBank, explodedOffset, headTop, intakeBank } from "./layout";

const radians = (degrees: number) => (degrees * Math.PI) / 180;

export function buildVanos({ finishes, add, group, onTurn, onExplode }: Assembly) {
  const alloy = finishes.finish("vanos", "aluminium", "Unfocused");
  const steel = finishes.finish("vanos", "steel");
  const dark = finishes.finish("vanos", "dark");
  const plastic = finishes.finish("vanos", "plastic");
  const gasket = finishes.finish("vanos", "gasket");
  const copper = finishes.finish("vanos", "copper");

  const root = group("vanos");
  const faceX = -blockLength / 2 - 42;
  const camY = intakeBank.cam.y;
  const intakeZ = intakeBank.cam.z;
  const exhaustZ = exhaustBank.cam.z;

  const gasketOutline: ReadonlyArray<Point> = [
    [camY - 34, exhaustZ - 30],
    [camY + 28, exhaustZ - 30],
    [camY + 34, 0],
    [camY + 28, intakeZ + 30],
    [camY - 34, intakeZ + 30],
  ];
  const gasketHoles = [exhaustZ, intakeZ].map((z) => arc([camY, z], 24, 0, Math.PI * 2, 24));
  const gasketMesh = add("vanos", alongX(gasketOutline, 2, faceX + 2, gasketHoles), gasket, root);

  const housingOutline: ReadonlyArray<Point> = [
    [camY - 36, exhaustZ - 34],
    [camY + 30, exhaustZ - 34],
    [camY + 38, 0],
    [camY + 30, intakeZ + 34],
    [camY - 36, intakeZ + 34],
  ];
  const liftingEyeOutline: ReadonlyArray<Point> = [
    [headTop - 32, 90],
    [headTop + 6, 90],
    [headTop + 14, 108],
    [headTop + 6, 126],
    [headTop - 16, 126],
    [headTop - 32, 108],
  ];
  const liftingEye = alongX(
    liftingEyeOutline,
    9,
    faceX + 24,
    [arc([headTop - 6, 108], 10, 0, Math.PI * 2, 18)],
    1,
  );

  add(
    "vanos",
    merge(
      alongX(housingOutline, 16, faceX - 7, gasketHoles, 1.5),
      ...[exhaustZ, intakeZ].map((z) =>
        alongX(
          arc([camY, z], 34, 0, Math.PI * 2, 32),
          30,
          faceX - 27,
          [arc([camY, z], 24, 0, Math.PI * 2, 24)],
          1.2,
        ),
      ),
      new BoxGeometry(26, 40, intakeZ - exhaustZ + 12).translate(faceX - 23, camY - 8, 0),
      liftingEye,
    ),
    alloy,
    root,
  );

  const caps = [exhaustZ, intakeZ].map((z) =>
    merge(
      rodAlongX(34, 7, faceX - 45, camY, z),
      new CylinderGeometry(11, 11, 5, 6).rotateZ(Math.PI / 2).translate(faceX - 49, camY, z),
    ),
  );
  add("vanos", merge(...caps), alloy, root);

  const pistonsGroup = new Group();
  root.add(pistonsGroup);
  add(
    "vanos",
    merge(
      ...[exhaustZ, intakeZ].map((z) =>
        merge(rodAlongX(22.5, 22, faceX - 23, camY, z), rodAlongX(10, 26, faceX - 3, camY, z)),
      ),
    ),
    steel,
    pistonsGroup,
  );
  add(
    "vanos",
    merge(
      ...[exhaustZ, intakeZ].flatMap((z) =>
        [-6, 6].map((dx) =>
          new TorusGeometry(22.5, 1.5, 8, 28)
            .rotateY(Math.PI / 2)
            .translate(faceX - 23 + dx, camY, z),
        ),
      ),
    ),
    gasket,
    pistonsGroup,
  );

  const solenoids = (
    [
      { z: intakeZ, side: 1 },
      { z: exhaustZ, side: -1 },
    ] as const
  ).map(({ z, side }) =>
    merge(
      new CylinderGeometry(14, 14, 28, 24)
        .rotateX(Math.PI / 2)
        .translate(faceX - 25, camY - 6, z + side * 44),
      new CylinderGeometry(17, 17, 7, 6)
        .rotateX(Math.PI / 2)
        .translate(faceX - 25, camY - 6, z + side * 34),
    ),
  );
  add("vanos", merge(...solenoids), steel, root);

  const connectors = (
    [
      { z: intakeZ, side: 1 },
      { z: exhaustZ, side: -1 },
    ] as const
  ).map(({ z, side }) =>
    new BoxGeometry(16, 16, 16).translate(faceX - 25, camY - 6, z + side * 62),
  );
  add("vanos", merge(...connectors), plastic, root);

  add(
    "vanos",
    merge(
      new TorusGeometry(13.5, 1.4, 8, 20).translate(faceX - 25, camY - 6, intakeZ + 32),
      new TorusGeometry(13.5, 1.4, 8, 20).translate(faceX - 25, camY - 6, exhaustZ - 32),
    ),
    gasket,
    root,
  );

  const banjoZ = intakeZ + 32;
  const banjoY = camY - 26;
  const lineCurve = new CatmullRomCurve3([
    new Vector3(faceX - 16, banjoY, banjoZ + 6),
    new Vector3(faceX - 18, banjoY - 44, banjoZ + 18),
    new Vector3(-308, 214, 112),
    new Vector3(-284, 168, 110),
    new Vector3(-262, 146, 112),
  ]);
  add("vanos", new TubeGeometry(lineCurve, 28, 4, 10, false), dark, root);
  add(
    "vanos",
    merge(
      new CylinderGeometry(8.5, 8.5, 10, 6)
        .rotateX(Math.PI / 2)
        .translate(faceX - 16, banjoY, banjoZ + 11),
      new CylinderGeometry(10.5, 10.5, 3.5, 20)
        .rotateX(Math.PI / 2)
        .translate(faceX - 16, banjoY, banjoZ + 4),
    ),
    copper,
    root,
  );

  onTurn((crank) => {
    pistonsGroup.position.x = Math.sin(radians(crank / 2)) * 5;
  });

  const [dx, dy] = explodedOffset.vanos;
  onExplode((amount) => {
    gasketMesh.position.set(-dx * 0.45 * amount, (300 - dy) * amount, 0);
  });
}
