import { CatmullRomCurve3, CylinderGeometry, TorusGeometry, TubeGeometry, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Assembly } from "./assembly";
import { merge } from "./geometry";
import { blockLength, cylinderX, headTop } from "./layout";

export function buildBreathing({ finishes, add, group }: Assembly) {
  const plastic = finishes.finish("breathing", "plastic", "Unfocused");
  const rubber = finishes.finish("breathing", "rubber", "Unfocused");
  const dark = finishes.finish("breathing", "dark", "Unfocused");
  const dipstick = finishes.finish("breathing", "dipstick", "Unfocused");
  const gasket = finishes.finish("breathing", "gasket");

  const root = group("breathing");
  const valveX = -108;
  const valveY = 148;
  const valveZ = 114;

  add(
    "breathing",
    merge(
      new CylinderGeometry(22, 13, 56, 24).translate(valveX, valveY, valveZ),
      new CylinderGeometry(24, 24, 18, 24)
        .rotateX(Math.PI / 2)
        .translate(valveX, valveY + 12, valveZ + 18),
      new CylinderGeometry(8.5, 8.5, 18, 16).translate(valveX, valveY - 34, valveZ),
    ),
    plastic,
    root,
  );

  const coverVent = new CatmullRomCurve3([
    new Vector3(-blockLength / 2 + 12, headTop + 31, 92),
    new Vector3(-blockLength / 2 - 4, headTop + 20, 126),
    new Vector3(-254, 286, 144),
    new Vector3(-190, 232, 132),
    new Vector3(valveX - 8, valveY + 28, valveZ + 8),
  ]);
  const railCurve = new CatmullRomCurve3([
    new Vector3(valveX + 10, valveY + 26, valveZ - 2),
    new Vector3(-76, 224, 122),
    new Vector3(-50, 276, 138),
    new Vector3(cylinderX(1), 296, 144),
  ]);
  const railSpan = new CatmullRomCurve3([
    new Vector3(cylinderX(1), 296, 144),
    new Vector3(cylinderX(6), 296, 144),
  ]);
  const drainHose = new CatmullRomCurve3([
    new Vector3(valveX, valveY - 40, valveZ),
    new Vector3(-74, 86, 112),
    new Vector3(-20, 42, 110),
    new Vector3(-4, 18, 108),
  ]);

  add(
    "breathing",
    merge(
      new TubeGeometry(coverVent, 28, 8.5, 12, false),
      new TubeGeometry(railCurve, 22, 7, 10, false),
      new TubeGeometry(railSpan, 24, 6, 10, false),
      new TubeGeometry(drainHose, 20, 5.5, 10, false),
    ),
    rubber,
    root,
  );

  const dipstickTube = new CatmullRomCurve3([
    new Vector3(14, -70, 92),
    new Vector3(-2, 18, 108),
    new Vector3(-22, 118, 134),
    new Vector3(-40, 214, 204),
    new Vector3(-48, 272, 244),
  ]);
  add("breathing", new TubeGeometry(dipstickTube, 28, 5.5, 12, false), dark, root);
  add(
    "breathing",
    merge(
      new CylinderGeometry(7, 7, 14, 14).rotateX(0.32).translate(-49, 278, 247),
      new TorusGeometry(13, 3.2, 8, 20).rotateY(0.4).translate(-51, 294, 252),
      new RoundedBoxGeometry(10, 10, 8, 1, 2).translate(-50, 282, 249),
    ),
    dipstick,
    root,
  ).name = "Oil dipstick pull handle, intake side";
  add(
    "breathing",
    new TorusGeometry(7.5, 1.5, 8, 18).rotateX(Math.PI / 2).translate(14, -68, 92),
    gasket,
    root,
  );
}
