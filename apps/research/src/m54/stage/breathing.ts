import { CatmullRomCurve3, CylinderGeometry, TorusGeometry, TubeGeometry, Vector3 } from "three";
import type { Assembly } from "./assembly";
import { merge } from "./geometry";
import { blockLength, cylinderX, headTop } from "./layout";

export function buildBreathing({ finishes, add, group }: Assembly) {
  const plastic = finishes.finish("breathing", "plastic", "Unfocused");
  const rubber = finishes.finish("breathing", "rubber", "Unfocused");
  const dark = finishes.finish("breathing", "dark", "Unfocused");
  const gasket = finishes.finish("breathing", "gasket");

  const root = group("breathing");
  const valveX = -115;
  const valveY = 148;
  const valveZ = 112;

  add(
    "breathing",
    merge(
      new CylinderGeometry(22, 13, 56, 24).translate(valveX, valveY, valveZ),
      new CylinderGeometry(24, 24, 20, 24)
        .rotateX(Math.PI / 2)
        .translate(valveX, valveY + 12, valveZ + 18),
      new CylinderGeometry(9, 9, 18, 16).translate(valveX, valveY - 34, valveZ),
    ),
    plastic,
    root,
  );

  const coverVent = new CatmullRomCurve3([
    new Vector3(-blockLength / 2 + 18, headTop + 34, 80),
    new Vector3(-blockLength / 2 + 12, headTop + 20, 118),
    new Vector3(-210, 250, 128),
    new Vector3(valveX - 8, valveY + 30, valveZ + 6),
  ]);
  const railCurve = new CatmullRomCurve3([
    new Vector3(valveX + 10, valveY + 28, valveZ - 4),
    new Vector3(-75, 224, 116),
    new Vector3(-50, 260, 102),
    new Vector3(cylinderX(1), 260, 100),
  ]);
  const railSpan = new CatmullRomCurve3([
    new Vector3(cylinderX(1), 260, 100),
    new Vector3(cylinderX(6), 260, 100),
  ]);
  const drainHose = new CatmullRomCurve3([
    new Vector3(valveX, valveY - 40, valveZ),
    new Vector3(-86, 70, 118),
    new Vector3(-36, 18, 116),
  ]);

  add(
    "breathing",
    merge(
      new TubeGeometry(coverVent, 28, 9, 12, false),
      new TubeGeometry(railCurve, 22, 7.5, 10, false),
      new TubeGeometry(railSpan, 24, 6.5, 10, false),
      new TubeGeometry(drainHose, 20, 6.5, 10, false),
    ),
    rubber,
    root,
  );

  const dipstickTube = new CatmullRomCurve3([
    new Vector3(-28, -58, 98),
    new Vector3(-32, 18, 114),
    new Vector3(-26, 130, 122),
    new Vector3(-18, 255, 124),
  ]);
  add(
    "breathing",
    merge(
      new TubeGeometry(dipstickTube, 28, 6.5, 12, false),
      new TorusGeometry(14, 3.2, 8, 20).translate(-18, 272, 124),
    ),
    dark,
    root,
  );
  add(
    "breathing",
    new TorusGeometry(8, 1.8, 8, 20).rotateX(Math.PI / 2).translate(-28, -58, 98),
    gasket,
    root,
  );
}
