import { Schema } from "effect";

export const VariantId = Schema.Literals(["B22", "B25", "B30"]);
export type VariantId = typeof VariantId.Type;

export type CamSpec = {
  readonly lift: number;
  readonly duration: number;
  readonly peak: number;
};

export type Variant = {
  readonly id: VariantId;
  readonly litres: string;
  readonly displacement: number;
  readonly bore: number;
  readonly stroke: number;
  readonly rod: number;
  readonly compression: string;
  readonly power: string;
  readonly torque: string;
  readonly valves: { readonly intake: number; readonly exhaust: number };
  readonly intakeCam: CamSpec;
  readonly exhaustCam: CamSpec;
};

const exhaustCam: CamSpec = { lift: 9, duration: 244, peak: 260 };
const smallIntakeCam: CamSpec = { lift: 9, duration: 228, peak: 460 };

export const variants: Readonly<Record<VariantId, Variant>> = {
  B22: {
    id: "B22",
    litres: "2.2",
    displacement: 2171,
    bore: 80,
    stroke: 72,
    rod: 145,
    compression: "10.8:1",
    power: "125 kW at 6,100 rpm",
    torque: "210 Nm at 3,500 rpm",
    valves: { intake: 30, exhaust: 27 },
    intakeCam: smallIntakeCam,
    exhaustCam,
  },
  B25: {
    id: "B25",
    litres: "2.5",
    displacement: 2494,
    bore: 84,
    stroke: 75,
    rod: 145,
    compression: "10.5:1",
    power: "141 kW at 6,000 rpm",
    torque: "245 Nm at 3,500 rpm",
    valves: { intake: 33, exhaust: 30.5 },
    intakeCam: smallIntakeCam,
    exhaustCam,
  },
  B30: {
    id: "B30",
    litres: "3.0",
    displacement: 2979,
    bore: 84,
    stroke: 89.6,
    rod: 135,
    compression: "10.2:1",
    power: "170 kW at 5,900 rpm",
    torque: "300 Nm at 3,500 rpm",
    valves: { intake: 33, exhaust: 30.5 },
    intakeCam: { lift: 9.7, duration: 240, peak: 460 },
    exhaustCam,
  },
};

export const variantList: ReadonlyArray<Variant> = [variants.B22, variants.B25, variants.B30];

export const cycle = 720;
export const firingOrder = [1, 5, 3, 6, 2, 4] as const;
export const cylinders = [1, 2, 3, 4, 5, 6] as const;
export type Cylinder = (typeof cylinders)[number];

export const strokes = ["Power", "Exhaust", "Intake", "Compression"] as const;
export type Stroke = (typeof strokes)[number];

const radians = (degrees: number) => (degrees * Math.PI) / 180;
export const wrap = (degrees: number) => ((degrees % cycle) + cycle) % cycle;

export const firingAngle = (cylinder: Cylinder) =>
  firingOrder.indexOf(cylinder) * (cycle / firingOrder.length);

export const cylinderPhase = (cylinder: Cylinder, crank: number) =>
  wrap(crank - firingAngle(cylinder));

export function strokeAt(cylinder: Cylinder, crank: number): Stroke {
  return strokes[Math.floor(cylinderPhase(cylinder, crank) / 180)] ?? "Compression";
}

export function pinHeight(variant: Variant, cylinder: Cylinder, crank: number): number {
  const angle = radians(crank - firingAngle(cylinder));
  const throwRadius = variant.stroke / 2;
  return (
    throwRadius * Math.cos(angle) +
    Math.sqrt(variant.rod ** 2 - (throwRadius * Math.sin(angle)) ** 2)
  );
}

export const pistonTravel = (variant: Variant, cylinder: Cylinder, crank: number) =>
  variant.stroke / 2 + variant.rod - pinHeight(variant, cylinder, crank);

export const camBaseRadius = 17;

export type LobeShape = { readonly offset: number; readonly nose: number };

export function lobeShape(cam: CamSpec): LobeShape {
  const opening = Math.cos(radians(cam.duration / 4));
  const offset = cam.lift / (1 - opening);
  return { offset, nose: camBaseRadius - offset * opening };
}

export function valveLift(cam: CamSpec, cylinder: Cylinder, crank: number): number {
  const fromPeak = wrap(cylinderPhase(cylinder, crank) - cam.peak + cycle / 2) - cycle / 2;
  const { offset, nose } = lobeShape(cam);
  return Math.max(0, offset * Math.cos(radians(fromPeak / 2)) + nose - camBaseRadius);
}

export const sweptVolume = (variant: Variant) =>
  ((Math.PI / 4) * variant.bore ** 2 * variant.stroke * cylinders.length) / 1000;

export const meanPistonSpeed = (variant: Variant, rpm: number) =>
  (2 * variant.stroke * rpm) / 60_000;
