import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  Object3D,
  QuadraticBezierCurve,
  TubeGeometry,
  Vector2,
  Vector3,
} from "three";
import { camBaseRadius, cylinders, firingAngle, lobeShape, valveLift } from "../engine";
import type { CamSpec } from "../engine";
import type { Assembly } from "./assembly";
import { alongX, arc, merge, rodAlongX, sprocket, turned } from "./geometry";
import type { Point } from "./geometry";
import { camSprocket, chainPath, chainPitch, crankSprocket, upperSprocket } from "./chain-path";
import {
  blockLength,
  chainX,
  cylinderX,
  exhaustBank,
  intakeBank,
  lifterHeight,
  mainJournalX,
  valveLength,
} from "./layout";
import type { Bank } from "./layout";

const radians = (degrees: number) => (degrees * Math.PI) / 180;
const valveOffsets = [-17, 17] as const;
const springSeat = 58;
const springTop = 98;

type Side = { readonly bank: Bank; readonly cam: CamSpec; readonly valve: number };

const sidesOf = ({ variant }: Assembly): ReadonlyArray<Side> => [
  { bank: intakeBank, cam: variant.intakeCam, valve: variant.valves.intake },
  { bank: exhaustBank, cam: variant.exhaustCam, valve: variant.valves.exhaust },
];

function springGeometry() {
  const coils = 5.5;
  const points = Array.from({ length: 111 }, (_, index) => {
    const progress = index / 110;
    const angle = progress * coils * Math.PI * 2;
    return new Vector3(Math.cos(angle) * 11.5, progress, Math.sin(angle) * 11.5);
  });
  const height = springTop - springSeat;
  return new TubeGeometry(
    new CatmullRomCurve3(points.map((point) => point.setY(point.y * height))),
    150,
    1.7,
    7,
  );
}

export function buildValves(assembly: Assembly) {
  const { finishes, add, group, onTurn } = assembly;
  const steel = finishes.finish("valves", "steel");
  const dark = finishes.finish("valves", "dark");
  const iron = finishes.finish("valves", "iron");
  const seal = finishes.finish("valves", "gasket");
  const spring = springGeometry();
  const height = springTop - springSeat;

  for (const { bank, cam, valve } of sidesOf(assembly)) {
    const radius = valve / 2;
    const stem = turned(
      [
        [0, 0],
        [radius, 0],
        [radius, 1.6],
        [radius - 2.4, 4],
        [radius * 0.45, 9],
        [3, 18],
        [3, valveLength],
        [0, valveLength],
      ],
      32,
    );
    const retainer = turned(
      [
        [3, springTop],
        [14, springTop],
        [14, springTop + 3],
        [6, springTop + 6],
        [3, springTop + 6],
      ],
      28,
    );
    const lifter = turned(
      [
        [0, valveLength],
        [15, valveLength],
        [15, valveLength - 16],
        [16, valveLength - 16],
        [16, valveLength + lifterHeight],
        [0, valveLength + lifterHeight],
      ],
      36,
    );
    const stemSeal = turned(
      [
        [3.2, springSeat - 4],
        [6.5, springSeat - 4],
        [6.5, springSeat + 6],
        [3.2, springSeat + 9],
      ],
      20,
    );

    for (const cylinder of cylinders) {
      for (const offset of valveOffsets) {
        const line = new Group();
        line.position.set(cylinderX(cylinder) + offset, bank.seat.y, bank.seat.z);
        line.rotation.x = bank.tilt;
        group("valves").add(line);
        const moving = new Group();
        line.add(moving);
        add("valves", stem, steel, moving);
        add("valves", retainer, dark, moving);
        add("valves", lifter, iron, moving);
        add("valves", stemSeal, seal, line);
        const coil = add("valves", spring, dark, line);
        coil.position.y = springSeat;
        onTurn((degrees) => {
          const lift = valveLift(cam, cylinder, degrees);
          moving.position.y = -lift;
          coil.scale.y = (height - lift) / height;
        });
      }
    }
  }
}

function lobeOutline(cam: CamSpec): ReadonlyArray<Point> {
  const { offset, nose } = lobeShape(cam);
  const flank = Math.acos((camBaseRadius - nose) / offset);
  return [
    ...arc([offset, 0], nose, -flank, flank, 20),
    ...arc([0, 0], camBaseRadius, flank, Math.PI * 2 - flank, 36),
  ];
}

export function buildCamshafts(assembly: Assembly) {
  const { finishes, add, group, onTurn } = assembly;
  const iron = finishes.finish("camshafts", "iron");
  const ground = finishes.finish("camshafts", "steel");
  const dark = finishes.finish("camshafts", "dark");

  for (const { bank, cam } of sidesOf(assembly)) {
    const shaft = new Group();
    shaft.position.set(0, bank.cam.y, bank.cam.z);
    group("camshafts").add(shaft);
    add("camshafts", rodAlongX(11, blockLength + 44, -20), iron, shaft);
    add(
      "camshafts",
      merge(...mainJournalX.map((x) => rodAlongX(13, 15, x * 0.985))),
      ground,
      shaft,
    );

    const towardsLifter = Math.atan2(-bank.direction.z, -bank.direction.y);
    const lobes = cylinders.flatMap((cylinder) =>
      valveOffsets.map((offset) =>
        alongX(lobeOutline(cam), 13, cylinderX(cylinder) + offset, [], 0.8).rotateX(
          towardsLifter - radians(firingAngle(cylinder) + cam.peak) / 2,
        ),
      ),
    );
    add("camshafts", merge(...lobes), ground, shaft);

    if (bank.side < 0) {
      add(
        "camshafts",
        sprocket(camSprocket.teeth, camSprocket.radius, 7, chainX.lower),
        dark,
        shaft,
      );
    }
    add(
      "camshafts",
      sprocket(upperSprocket.teeth, upperSprocket.radius, 7, chainX.upper),
      dark,
      shaft,
    );
    onTurn((degrees) => {
      shaft.rotation.x = radians(degrees) / 2;
    });
  }
}

function guideRail(from: Point, to: Point, bow: number) {
  const middle: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + bow];
  const curve = new QuadraticBezierCurve(
    new Vector2(...from),
    new Vector2(...middle),
    new Vector2(...to),
  );
  const points = curve.getPoints(18);
  const outline: ReadonlyArray<Point> = [
    ...points.map((point): Point => [point.x, point.y - 3.5]),
    ...[...points].reverse().map((point): Point => [point.x, point.y + 3.5]),
  ];
  return alongX(outline, 13, chainX.lower);
}

export function buildChains({ finishes, addInstances, onTurn, add }: Assembly) {
  const steel = finishes.finish("timing-chain", "steel");
  const plastic = finishes.finish("timing-chain", "plastic");
  const exhaustWheel: readonly [number, number] = [exhaustBank.cam.y, exhaustBank.cam.z];
  const intakeWheel: readonly [number, number] = [intakeBank.cam.y, intakeBank.cam.z];
  const scratch = new Object3D();

  const chain = (path: ReturnType<typeof chainPath>, x: number, speed: number) => {
    const count = Math.round(path.length / chainPitch);
    const link = merge(
      ...[-1, 1].map((side) =>
        new BoxGeometry(1.5, 6.6, chainPitch * 0.94).translate(side * 4.6, 0, 0),
      ),
      new CylinderGeometry(2.7, 2.7, 9.4, 10).rotateZ(Math.PI / 2),
    );
    const links = addInstances("timing-chain", link, steel, count);
    links.frustumCulled = false;
    onTurn((degrees) => {
      const travelled = radians(degrees) * speed;
      for (let index = 0; index < count; index += 1) {
        const { y, z, angle } = path.at(travelled + (index / count) * path.length);
        scratch.position.set(x, y, z);
        scratch.rotation.set(angle, 0, 0);
        scratch.updateMatrix();
        links.setMatrixAt(index, scratch.matrix);
      }
      links.instanceMatrix.needsUpdate = true;
      links.computeBoundingSphere();
    });
  };

  chain(
    chainPath(
      { centre: [0, 0], radius: crankSprocket.radius },
      { centre: exhaustWheel, radius: camSprocket.radius },
    ),
    chainX.lower,
    crankSprocket.radius,
  );
  chain(
    chainPath(
      { centre: exhaustWheel, radius: upperSprocket.radius },
      { centre: intakeWheel, radius: upperSprocket.radius },
    ),
    chainX.upper,
    upperSprocket.radius / 2,
  );

  const [camY, camZ] = exhaustWheel;
  add(
    "timing-chain",
    merge(
      guideRail([44, -37], [camY - 58, camZ - 53], -6),
      guideRail([44, 35], [camY - 52, camZ + 53], 6),
    ),
    plastic,
  );
}
