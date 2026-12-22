import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import { cylinders } from "../engine";
import type { Assembly } from "./assembly";
import { merge, rodAlongX } from "./geometry";
import { blockLength, cylinderX, deckHeight, explodedOffset } from "./layout";

export function buildIntakeFuel({ finishes, add, group, onExplode }: Assembly) {
  const plastic = finishes.finish("intake-fuel", "plastic", "Unfocused");
  const rubber = finishes.finish("intake-fuel", "rubber", "Unfocused");
  const alloy = finishes.finish("intake-fuel", "aluminium", "Unfocused");
  const steel = finishes.finish("intake-fuel", "steel", "Unfocused");
  const dark = finishes.finish("intake-fuel", "dark", "Unfocused");
  const gasket = finishes.finish("intake-fuel", "gasket", "Unfocused");

  const root = group("intake-fuel");
  const portY = deckHeight + 61;

  const runnerGaskets = cylinders.map((c) =>
    new TorusGeometry(19, 2.2, 8, 28).scale(1.3, 1, 1).translate(cylinderX(c), portY, 94.5),
  );
  const gasketMesh = add("intake-fuel", merge(...runnerGaskets), gasket, root);

  const runners = cylinders.map((c) => {
    const x = cylinderX(c);
    const curve = new CatmullRomCurve3([
      new Vector3(x, portY, 97),
      new Vector3(x, portY + 26, 134),
      new Vector3(x, portY + 12, 174),
      new Vector3(x, portY - 16, 186),
    ]);
    return new TubeGeometry(curve, 18, 17.5, 14, false);
  });
  const plenum = merge(
    new BoxGeometry(blockLength - 36, 18, 10).translate(0, portY, 99),
    ...runners,
    rodAlongX(38, blockLength - 40, 0, portY - 22, 188),
    new BoxGeometry(blockLength - 56, 54, 48).translate(0, portY - 36, 172),
  );
  add("intake-fuel", plenum, plastic, root);

  add(
    "intake-fuel",
    merge(
      new BoxGeometry(66, 54, 34).translate(-12, portY - 38, 214),
      new CylinderGeometry(17, 17, 26, 20).rotateX(Math.PI / 2).translate(-34, portY - 38, 232),
    ),
    dark,
    root,
  );
  add(
    "intake-fuel",
    new TorusGeometry(24, 2.2, 8, 24).translate(-12, portY - 38, 196),
    gasket,
    root,
  );

  add(
    "intake-fuel",
    merge(
      new CylinderGeometry(34, 34, 44, 28).rotateX(Math.PI / 2).translate(-12, portY - 94, 176),
      new BoxGeometry(36, 28, 30).translate(22, portY - 94, 178),
      rodAlongX(16, 62, -12, portY - 62, 152),
    ),
    alloy,
    root,
  );
  add(
    "intake-fuel",
    new TorusGeometry(34, 2.2, 8, 28).translate(-12, portY - 94, 154),
    gasket,
    root,
  );

  const bootCurve = new CatmullRomCurve3([
    new Vector3(-12, portY - 94, 198),
    new Vector3(-68, portY - 98, 216),
    new Vector3(-148, portY - 88, 214),
    new Vector3(-206, portY - 82, 206),
  ]);
  add("intake-fuel", new TubeGeometry(bootCurve, 22, 29, 16, false), rubber, root);
  add(
    "intake-fuel",
    merge(
      rodAlongX(33, 66, -242, portY - 82, 206),
      new BoxGeometry(26, 24, 22).translate(-242, portY - 46, 206),
    ),
    dark,
    root,
  );

  const railY = portY + 46;
  const railZ = 122;
  add(
    "intake-fuel",
    merge(
      rodAlongX(8.5, blockLength - 48, 0, railY, railZ),
      ...cylinders.map((c) =>
        new CylinderGeometry(7.5, 5.5, 42, 14)
          .rotateX(-0.55)
          .translate(cylinderX(c), railY - 18, railZ - 11),
      ),
    ),
    steel,
    root,
  );
  add(
    "intake-fuel",
    merge(
      ...cylinders.flatMap((c) => [
        new TorusGeometry(6.5, 1.5, 8, 16)
          .rotateX(Math.PI / 2 - 0.55)
          .translate(cylinderX(c), railY - 4, railZ - 3),
        new TorusGeometry(6.5, 1.5, 8, 16)
          .rotateX(Math.PI / 2 - 0.55)
          .translate(cylinderX(c), railY - 32, railZ - 19),
      ]),
    ),
    gasket,
    root,
  );

  const [, dy, dz] = explodedOffset["intake-fuel"];
  onExplode((amount) => {
    gasketMesh.position.set(0, (300 - dy) * 0.5 * amount, -dz * 0.48 * amount);
  });
}
