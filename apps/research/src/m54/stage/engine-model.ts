import { CylinderGeometry, Mesh, MeshBasicMaterial } from "three";
import type { Plane } from "three";
import { cylinders, pinHeight, strokeAt, variants } from "../engine";
import type { VariantId } from "../engine";
import type { PartId } from "../parts";
import { createAssembly } from "./assembly";
import { buildBackEnd } from "./back-end";
import { buildCrankshaft, buildPistons, buildRods } from "./bottom-end";
import { buildBreathing } from "./breathing";
import { buildBlock, buildCover, buildHead, buildHeadGasket, buildPan } from "./castings";
import { buildCooling } from "./cooling";
import { buildExhaust } from "./exhaust";
import { createFinishes, strokeColours } from "./finishes";
import type { Inspection } from "./settings";
import { inspectionPose } from "./inspection-layout";
import type { Prominence } from "./finishes";
import { buildFrontEnd } from "./front-end";
import { buildIgnition } from "./ignition";
import { buildIntakeFuel } from "./intake-fuel";
import { cylinderX, deckHeight, explodedOffset } from "./layout";
import { buildOilCircuit } from "./oil-circuit";
import { buildCamshafts, buildChains, buildValves } from "./top-end";
import { buildVanos } from "./vanos";

const explodedParts: ReadonlyArray<PartId> = [
  "oil-pan",
  "block",
  "head-gasket",
  "head",
  "valves",
  "camshafts",
  "timing-chain",
  "valve-cover",
  "ignition",
  "vanos",
  "cooling",
  "breathing",
  "intake-fuel",
  "oil-circuit",
  "exhaust",
  "front-end",
  "back-end",
];

export function createEngineModel(variantId: VariantId, clip: Plane) {
  const variant = variants[variantId];
  const finishes = createFinishes(clip);
  const { root, assembly, owners, turn, explode, dispose } = createAssembly(variant, finishes);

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
  const ignition = buildIgnition(assembly);
  buildVanos(assembly);
  buildCooling(assembly);
  buildBreathing(assembly);
  buildIntakeFuel(assembly);
  buildOilCircuit(assembly);
  buildExhaust(assembly);
  buildFrontEnd(assembly);
  buildBackEnd(assembly);

  const crown = deckHeight - variant.stroke / 2 - variant.rod;
  const gasShape = new CylinderGeometry(
    variant.bore / 2 - 0.8,
    variant.bore / 2 - 0.8,
    1,
    48,
  ).translate(0, 0.5, 0);
  const gases = cylinders.map((cylinder) => {
    const material = new MeshBasicMaterial({
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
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
    explode: (amount: number, inspection: Inspection = "Assembled") => {
      for (const part of explodedParts) {
        const [x, y, z] = explodedOffset[part];
        assembly.group(part).position.set(x * amount, y * amount, z * amount);
      }
      pan.gasket.position.y = (pan.gasketLift - explodedOffset["oil-pan"][1]) * amount;
      cover.gasket.position.y = (cover.gasketLift - explodedOffset["valve-cover"][1]) * amount;
      explode(amount);
      const { coverLift, coilsLift } = inspectionPose(inspection, amount);
      assembly.group("valve-cover").position.y += coverLift;
      cover.gasket.position.y -= coverLift;
      ignition.setAccess(coilsLift, coverLift);
      cover.highlight(inspection === "CoverGasket");
    },
    cutaway: finishes.setCutaway,
    prominence: (rule: (part: PartId) => Prominence) => finishes.setProminence(rule),
    showGases: (visible: boolean) =>
      gases.forEach(({ mesh }) => {
        mesh.visible = visible;
      }),
    dispose: () => {
      dispose();
      gasShape.dispose();
      gases.forEach(({ material }) => material.dispose());
      finishes.dispose();
    },
  };
}

export type EngineModel = ReturnType<typeof createEngineModel>;
