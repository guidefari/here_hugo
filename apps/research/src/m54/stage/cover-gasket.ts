import { BoxGeometry, Group } from "three";
import type { Assembly } from "./assembly";
import { frame, merge, turned } from "./geometry";
import { blockLength, boreSpacing, cylinderX, headTop } from "./layout";

export function buildCoverGasket({ add, group, finishes }: Assembly) {
  const material = finishes.finish("valve-cover", "gasket");
  const gasket = new Group();
  gasket.name = "Tappet-cover gasket set";
  group("valve-cover").add(gasket);

  const timingExtend = 40;
  const outerLength = blockLength + timingExtend;
  const outerCentreX = -timingExtend / 2;

  const outerMain = frame(outerLength - 4, 182, 4.5, 16, 2.8, headTop, outerCentreX);
  const frontScallops = [-48, 48].map((z) =>
    turned(
      [
        [20, 0],
        [24.5, 0],
        [24.5, 4],
        [20, 4],
        [20, 0],
      ],
      20,
    )
      .rotateZ(Math.PI / 2)
      .scale(1, 0.45, 1)
      .translate(-blockLength / 2 - timingExtend + 2, headTop + 1.5, z),
  );
  const outer = add("valve-cover", merge(outerMain, ...frontScallops), material, gasket);
  outer.name = "Outer tappet-cover gasket, seated on the cylinder head";

  for (const middle of [2 as const, 5 as const]) {
    const centre = cylinderX(middle);
    const collars = [-boreSpacing, 0, boreSpacing].map((offset) =>
      turned(
        [
          [11.5, 0],
          [17, 0],
          [17, 3.5],
          [11.5, 3.5],
          [11.5, 0],
        ],
        28,
      ).translate(centre + offset, headTop + 11, 0),
    );
    const bridges = [-1, 1].map((side) =>
      new BoxGeometry(boreSpacing - 28, 2.5, 7).translate(
        centre + (side * boreSpacing) / 2,
        headTop + 12.25,
        0,
      ),
    );
    const eyes = [-1, 1].map((side) =>
      turned(
        [
          [3, 0],
          [7, 0],
          [7, 2.5],
          [3, 2.5],
          [3, 0],
        ],
        16,
      ).translate(centre + side * (boreSpacing + 21), headTop + 11, 0),
    );
    const strip = add("valve-cover", merge(...collars, ...bridges, ...eyes), material, gasket);
    strip.name = `Plug-well seal strip: cylinders ${middle - 1} to ${middle + 1}`;
  }
  let highlighted: boolean | null = null;
  return {
    gasket,
    highlight: (active: boolean) => {
      if (highlighted !== active) {
        material.color.set(active ? "#e8703a" : "#1b1e21");
        highlighted = active;
      }
    },
  };
}
