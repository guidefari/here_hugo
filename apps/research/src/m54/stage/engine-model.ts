import { CylinderGeometry, Mesh, MeshBasicMaterial } from "three";
import type { Plane } from "three";
import { cylinders, pinHeight, strokeAt, variants } from "../engine";
import type { VariantId } from "../engine";
import type { PartId } from "../parts";
import { createAssembly } from "./assembly";
import { buildCrankshaft, buildPistons, buildRods } from "./bottom-end";
import { buildBlock, buildCover, buildHead, buildHeadGasket, buildPan } from "./castings";
import { createFinishes, strokeColours } from "./finishes";
import type { Prominence } from "./finishes";
import { chainOffset, cylinderX, deckHeight, explodedLift } from "./layout";
import { buildCamshafts, buildChains, buildValves } from "./top-end";

const liftedParts: ReadonlyArray<PartId> = [
  "oil-pan",
  "block",
  "head-gasket",
  "head",
  "valves",
  "camshafts",
  "valve-cover",
];

export function createEngineModel(variantId: VariantId, clip: Plane) {
  const variant = variants[variantId];
  const finishes = createFinishes(clip);
  const { root, assembly, owners, turn, dispose } = createAssembly(variant, finishes);

  buildCrankshaft(assembly);
  buildRods(assembly);
  buildPistons(assembly);
  buildBlock(assembly);
  buildHeadGasket(assembly);
  buildHead(assembly);
  buildValves(assembly);
  buildCamshafts(assembly);
  buildChains(assembly);
  const pan = buildPan(assembly);
  const cover = buildCover(assembly);

  const crown = deckHeight - variant.stroke / 2 - variant.rod;
  const gasShape = new CylinderGeometry(
    variant.bore / 2 - 0.8,
    variant.bore / 2 - 0.8,
    1,
    48,
  ).translate(0, 0.5, 0);
  const gases = cylinders.map((cylinder) => {
    const material = new MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false });
    const mesh = new Mesh(gasShape, material);
    mesh.position.x = cylinderX(cylinder);
    mesh.renderOrder = 2;
    root.add(mesh);
    return { cylinder, mesh, material };
  });

  return {
    root,
    owners,
    turn: (crank: number) => {
      turn(crank);
      for (const { cylinder, mesh, material } of gases) {
        const floor = pinHeight(variant, cylinder, crank) + crown;
        mesh.position.y = floor;
        mesh.scale.y = deckHeight + 7 - floor;
        material.color.set(strokeColours[strokeAt(cylinder, crank)]);
      }
    },
    explode: (amount: number) => {
      for (const part of liftedParts) {
        assembly.group(part).position.y = explodedLift[part] * amount;
      }
      assembly.group("timing-chain").position.x = chainOffset * amount;
      pan.gasket.position.y = (pan.gasketLift - explodedLift["oil-pan"]) * amount;
      cover.gasket.position.y = (cover.gasketLift - explodedLift["valve-cover"]) * amount;
    },
    cutaway: finishes.setCutaway,
    prominence: (rule: (part: PartId) => Prominence) => finishes.setProminence(rule),
    showGases: (visible: boolean) =>
      gases.forEach(({ mesh }) => {
        mesh.visible = visible;
      }),
    dispose: () => {
      dispose();
      gases.forEach(({ material }) => material.dispose());
      finishes.dispose();
    },
  };
}

export type EngineModel = ReturnType<typeof createEngineModel>;
