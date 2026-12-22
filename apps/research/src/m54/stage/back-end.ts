import { BoxGeometry, Group, TorusGeometry } from "three";
import type { Assembly } from "./assembly";
import { alongX, arc, merge, rodAlongX, sprocket } from "./geometry";
import type { Point } from "./geometry";
import { blockLength, explodedOffset } from "./layout";

const radians = (degrees: number) => (degrees * Math.PI) / 180;

export function buildBackEnd({ finishes, add, group, onTurn, onExplode }: Assembly) {
  const alloy = finishes.finish("back-end", "aluminium");
  const iron = finishes.finish("back-end", "iron");
  const steel = finishes.finish("back-end", "steel");
  const dark = finishes.finish("back-end", "dark");
  const graphite = finishes.finish("back-end", "graphite");
  const gasket = finishes.finish("back-end", "gasket");

  const root = group("back-end");
  const rearX = blockLength / 2;

  const coverGasketGroup = new Group();
  const coverGroup = new Group();
  const flywheelGroup = new Group();
  const discGroup = new Group();
  const plateGroup = new Group();
  const releaseGroup = new Group();
  root.add(coverGasketGroup, coverGroup, flywheelGroup, discGroup, plateGroup, releaseGroup);

  const coverOutline: ReadonlyArray<Point> = [
    [-58, -86],
    [48, -86],
    [76, -54],
    [76, 54],
    [48, 86],
    [-58, 86],
  ];
  const sealHole = arc([0, 0], 54, 0, Math.PI * 2, 32);

  add("back-end", alongX(coverOutline, 2, rearX + 2, [sealHole]), gasket, coverGasketGroup);
  add("back-end", alongX(coverOutline, 10, rearX + 9, [sealHole], 1), alloy, coverGroup);
  add(
    "back-end",
    new TorusGeometry(50, 5.5, 10, 36).rotateY(Math.PI / 2).translate(rearX + 11, 0, 0),
    gasket,
    coverGroup,
  );

  add(
    "back-end",
    alongX(arc([0, 0], 16, 0, Math.PI * 2, 24), 10, rearX + 18, [
      arc([0, 0], 7.5, 0, Math.PI * 2, 18),
    ]),
    steel,
    flywheelGroup,
  );

  const flywheelBolts = Array.from({ length: 8 }, (_, index) => {
    const angle = (index / 8) * Math.PI * 2;
    return rodAlongX(6, 12, rearX + 46, Math.cos(angle) * 32, Math.sin(angle) * 32);
  });
  add(
    "back-end",
    merge(
      rodAlongX(124, 24, rearX + 34, 0, 0),
      alongX(arc([0, 0], 122, 0, Math.PI * 2, 48), 12, rearX + 46, [
        arc([0, 0], 60, 0, Math.PI * 2, 32),
      ]),
      sprocket(72, 128, 10, rearX + 28),
    ),
    iron,
    flywheelGroup,
  );
  add("back-end", merge(...flywheelBolts), dark, flywheelGroup);

  add(
    "back-end",
    alongX(arc([0, 0], 114, 0, Math.PI * 2, 48), 8, rearX + 58, [
      arc([0, 0], 72, 0, Math.PI * 2, 36),
    ]),
    graphite,
    discGroup,
  );
  add(
    "back-end",
    merge(
      alongX(arc([0, 0], 74, 0, Math.PI * 2, 36), 4, rearX + 58, [
        arc([0, 0], 18, 0, Math.PI * 2, 24),
      ]),
      alongX(arc([0, 0], 22, 0, Math.PI * 2, 24), 22, rearX + 60, [
        arc([0, 0], 11, 0, Math.PI * 2, 16),
      ]),
    ),
    steel,
    discGroup,
  );

  const fingers = Array.from({ length: 18 }, (_, index) => {
    const angle = (index / 18) * Math.PI * 2;
    return new BoxGeometry(3, 56, 7)
      .rotateZ(-0.2)
      .rotateX(angle)
      .translate(rearX + 82, Math.cos(angle) * 58, Math.sin(angle) * 58);
  });
  add(
    "back-end",
    merge(
      alongX(
        arc([0, 0], 122, 0, Math.PI * 2, 48),
        24,
        rearX + 74,
        [arc([0, 0], 84, 0, Math.PI * 2, 36)],
        1.5,
      ),
      alongX(arc([0, 0], 100, 0, Math.PI * 2, 40), 6, rearX + 86, [
        arc([0, 0], 68, 0, Math.PI * 2, 32),
      ]),
    ),
    dark,
    plateGroup,
  );
  add("back-end", merge(...fingers), steel, plateGroup);

  add(
    "back-end",
    alongX(arc([0, 0], 34, 0, Math.PI * 2, 32), 20, rearX + 104, [
      arc([0, 0], 19, 0, Math.PI * 2, 24),
    ]),
    steel,
    releaseGroup,
  );
  add(
    "back-end",
    merge(
      new BoxGeometry(12, 24, 148).translate(rearX + 114, 0, 26),
      new BoxGeometry(18, 30, 28).translate(rearX + 114, 0, 102),
    ),
    dark,
    releaseGroup,
  );

  onTurn((crank) => {
    const angle = radians(crank);
    flywheelGroup.rotation.x = angle;
    discGroup.rotation.x = angle;
    plateGroup.rotation.x = angle;
  });

  const [dx] = explodedOffset["back-end"];
  onExplode((amount) => {
    coverGasketGroup.position.x = (28 - dx) * amount;
    coverGroup.position.x = (60 - dx) * amount;
    flywheelGroup.position.x = (120 - dx) * amount;
    discGroup.position.x = (182 - dx) * amount;
    plateGroup.position.x = (246 - dx) * amount;
    releaseGroup.position.x = (312 - dx) * amount;
  });
}
