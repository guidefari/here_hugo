import { coverGasketLift, explodedOffset, headTop } from "./layout";
import type { Inspection } from "./settings";

export function inspectionPose(inspection: Inspection, explode: number) {
  return {
    coverLift: inspection === "CoverGasket" ? 115 * (1 - explode) : 0,
    coilsLift: inspection === "Assembled" ? 0 : 175 * (1 - explode),
  };
}

export function inspectionMarkers(
  inspection: Inspection,
  explode: number,
): ReadonlyArray<{
  readonly text: string;
  readonly position: readonly [number, number, number];
}> {
  if (inspection === "CoverGasket") {
    const lift = coverGasketLift * explode;
    return [
      {
        text: "Outer tappet-cover gasket",
        position: [200, headTop + 2 + lift, -91],
      },
      {
        text: "Plug-well seals: two three-well strips",
        position: [-136.5, headTop + 13 + lift, 0],
      },
    ];
  }
  if (inspection === "Coils") {
    const lift =
      explodedOffset.ignition[1] * explode + inspectionPose(inspection, explode).coilsLift;
    return [
      {
        text: "Coil packs lift upward",
        position: [-136.5, headTop + 39 + lift, 0],
      },
      {
        text: "Ignition loom: exhaust side",
        position: [136.5, headTop + 36.5 + explodedOffset.ignition[1] * explode, -36],
      },
    ];
  }
  return [];
}
