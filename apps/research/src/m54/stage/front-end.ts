import { BoxGeometry, CatmullRomCurve3, Group, TorusGeometry, TubeGeometry, Vector3 } from "three";
import type { Assembly } from "./assembly";
import { alongX, arc, merge, rodAlongX } from "./geometry";
import type { Point } from "./geometry";
import { blockLength, deckHeight, explodedOffset } from "./layout";

const radians = (degrees: number) => (degrees * Math.PI) / 180;

function beltLoop(
  x: number,
  points: ReadonlyArray<readonly [y: number, z: number]>,
  width: number,
) {
  const curve = new CatmullRomCurve3(
    points.map(([y, z]) => new Vector3(x, y, z)),
    true,
  );
  return new TubeGeometry(curve, 64, width, 8, true);
}

export function buildFrontEnd({ finishes, add, group, onTurn, onExplode }: Assembly) {
  const alloy = finishes.finish("front-end", "aluminium", "Unfocused");
  const dark = finishes.finish("front-end", "dark", "Unfocused");
  const steel = finishes.finish("front-end", "steel", "Unfocused");
  const rubber = finishes.finish("front-end", "rubber", "Unfocused");
  const gasket = finishes.finish("front-end", "gasket", "Unfocused");

  const root = group("front-end");
  const coverX = -blockLength / 2 - 36;
  const mainBeltX = -blockLength / 2 - 84;
  const acBeltX = -blockLength / 2 - 64;

  const coverOutline: ReadonlyArray<Point> = [
    [-58, -94],
    [40, -94],
    [deckHeight - 2, -64],
    [deckHeight - 2, 64],
    [40, 94],
    [-58, 94],
  ];
  const crankHole = arc([0, 0], 31, 0, Math.PI * 2, 28);
  const pumpHole = arc([148, 0], 34, 0, Math.PI * 2, 28);

  const coverGasket = add(
    "front-end",
    alongX(coverOutline, 2.2, coverX + 12, [crankHole, pumpHole]),
    gasket,
    root,
  );

  add("front-end", alongX(coverOutline, 16, coverX, [crankHole, pumpHole], 1.5), alloy, root);
  add(
    "front-end",
    new TorusGeometry(28, 3.8, 10, 32).rotateY(Math.PI / 2).translate(coverX - 7, 0, 0),
    gasket,
    root,
  );

  add(
    "front-end",
    merge(
      rodAlongX(56, 104, coverX + 46, 146, 134),
      new BoxGeometry(90, 26, 22).translate(coverX + 44, 146, 94),
    ),
    alloy,
    root,
  );

  add(
    "front-end",
    merge(
      rodAlongX(38, 78, coverX + 38, 22, 126),
      new BoxGeometry(50, 22, 34).translate(coverX + 38, 22, 96),
    ),
    dark,
    root,
  );

  add(
    "front-end",
    merge(
      rodAlongX(54, 118, coverX + 52, 8, -132),
      new BoxGeometry(86, 26, 30).translate(coverX + 48, 8, -92),
    ),
    alloy,
    root,
  );

  const pulleys: Array<{ readonly node: Group; readonly ratio: number }> = [];
  const addPulley = (x: number, y: number, z: number, radius: number, ratio: number) => {
    const node = new Group();
    node.position.set(x, y, z);
    root.add(node);
    add(
      "front-end",
      merge(
        rodAlongX(radius, 15, 0, 0, 0),
        new BoxGeometry(17, radius * 1.6, 5),
        new BoxGeometry(17, 5, radius * 1.6),
      ),
      dark,
      node,
    );
    add("front-end", rodAlongX(10, 18, 0, 0, 0), steel, node);
    pulleys.push({ node, ratio });
  };

  addPulley(mainBeltX, 146, 134, 28, 2.2);
  addPulley(mainBeltX, 22, 126, 56, 1.15);
  addPulley(mainBeltX, 104, 72, 24, -2.5);
  addPulley(mainBeltX, 66, 48, 22, -2.7);
  addPulley(acBeltX, 8, -132, 48, 1.3);
  addPulley(acBeltX, 46, -68, 24, -2.5);

  const mainBelt = beltLoop(
    mainBeltX,
    [
      [-65, 0],
      [-48, -46],
      [0, -65],
      [78, -60],
      [148, -54],
      [196, -24],
      [200, 26],
      [186, 86],
      [174, 134],
      [146, 162],
      [88, 174],
      [22, 182],
      [-26, 152],
      [-40, 108],
      [-58, 52],
    ],
    4.2,
  );
  const acBelt = beltLoop(
    acBeltX,
    [
      [-63, 0],
      [-44, 46],
      [0, 63],
      [44, 44],
      [64, 0],
      [66, -44],
      [70, -70],
      [62, -110],
      [56, -132],
      [8, -180],
      [-40, -132],
      [-54, -68],
    ],
    3.6,
  );
  add("front-end", merge(mainBelt, acBelt), rubber, root);

  onTurn((crank) => {
    for (const { node, ratio } of pulleys) {
      node.rotation.x = radians(crank * ratio);
    }
  });

  const [dx] = explodedOffset["front-end"];
  onExplode((amount) => {
    coverGasket.position.x = -dx * 0.45 * amount;
  });
}
