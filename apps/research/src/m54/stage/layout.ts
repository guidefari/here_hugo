import { camBaseRadius } from "../engine";
import type { Cylinder } from "../engine";
import type { PartId } from "../parts";

export const boreSpacing = 91;
export const deckHeight = 208.12;
export const blockLength = boreSpacing * 6 + 26;
export const cylinderX = (cylinder: Cylinder) => (cylinder - 3.5) * boreSpacing;
export const mainJournalX = Array.from({ length: 7 }, (_, index) => (index - 3) * boreSpacing);
export const boltX = mainJournalX.map((x) => x * 0.985);
export const boltZ = 48;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

export type Bank = {
  readonly side: 1 | -1;
  readonly tilt: number;
  readonly seat: { readonly y: number; readonly z: number };
  readonly direction: { readonly y: number; readonly z: number };
  readonly cam: { readonly y: number; readonly z: number };
};

export const valveLength = 106;
export const lifterHeight = 5;

function bank(side: 1 | -1, degrees: number): Bank {
  const tilt = radians(degrees) * side;
  const seat = { y: deckHeight + 9, z: side * 17 };
  const direction = { y: Math.cos(tilt), z: Math.sin(tilt) };
  const reach = valveLength + lifterHeight + camBaseRadius;
  return {
    side,
    tilt,
    seat,
    direction,
    cam: { y: seat.y + direction.y * reach, z: seat.z + direction.z * reach },
  };
}

export const intakeBank = bank(1, 20.25);
export const exhaustBank = bank(-1, 19.25);

export const headTop = intakeBank.cam.y - 6;
export const chainX = { lower: -blockLength / 2 - 16, upper: -blockLength / 2 - 34 };

export type Offset3 = readonly [x: number, y: number, z: number];

export const explodedOffset: Readonly<Record<PartId, Offset3>> = {
  "oil-pan": [0, -130, 0],
  crankshaft: [0, 0, 0],
  rods: [0, 0, 0],
  pistons: [0, 0, 0],
  block: [0, 215, 0],
  "head-gasket": [0, 255, 0],
  head: [0, 300, 0],
  valves: [0, 410, 0],
  camshafts: [0, 465, 0],
  "timing-chain": [-190, 0, 0],
  "valve-cover": [0, 545, 0],
  ignition: [0, 625, 0],
  vanos: [-255, 360, 0],
  cooling: [-340, 0, 0],
  breathing: [0, 120, 175],
  "intake-fuel": [0, 210, 290],
  "oil-circuit": [0, 120, 140],
  exhaust: [0, 140, -230],
  "front-end": [-260, 0, 0],
  "back-end": [140, 0, 0],
};

export const panGasketLift = -65;
export const coverGasketLift = 508;

export type Focus = {
  readonly target: readonly [number, number, number];
  readonly direction: readonly [number, number, number];
  readonly radius: number;
  readonly company: ReadonlyArray<PartId>;
};

export const overviewFocus: Focus = {
  target: [-75, 132, 0],
  direction: [-0.62, 0.3, 1],
  radius: 515,
  company: [],
};

export const focuses: Readonly<Record<PartId, Focus>> = {
  "oil-pan": { target: [0, -70, 0], direction: [-0.7, 0.1, 1], radius: 300, company: [] },
  crankshaft: { target: [-45, 0, 0], direction: [-0.6, 0.4, 1], radius: 345, company: [] },
  rods: {
    target: [-90, 80, 0],
    direction: [-0.55, 0.2, 1],
    radius: 215,
    company: ["crankshaft", "pistons"],
  },
  pistons: {
    target: [-90, 130, 0],
    direction: [-0.5, 0.35, 1],
    radius: 215,
    company: ["rods", "crankshaft"],
  },
  block: { target: [0, 80, 0], direction: [-0.65, 0.55, 1], radius: 315, company: [] },
  "head-gasket": { target: [0, 208, 0], direction: [-0.3, 1.1, 0.8], radius: 290, company: [] },
  head: { target: [0, 270, 0], direction: [-0.9, 0.6, 1], radius: 300, company: ["valves"] },
  valves: {
    target: [-150, 275, 0],
    direction: [-1, 0.25, 0.9],
    radius: 165,
    company: ["camshafts"],
  },
  camshafts: { target: [0, 330, 0], direction: [-0.7, 0.5, 1], radius: 290, company: ["valves"] },
  "timing-chain": {
    target: [-300, 168, 0],
    direction: [-1, 0.18, 0.42],
    radius: 285,
    company: ["crankshaft", "camshafts"],
  },
  "valve-cover": {
    target: [0, 390, 0],
    direction: [-0.45, 0.9, -1],
    radius: 325,
    company: ["ignition", "head"],
  },
  ignition: {
    target: [-30, 405, 0],
    direction: [-0.45, 0.85, -1],
    radius: 315,
    company: ["valve-cover", "head", "pistons"],
  },
  vanos: {
    target: [-345, 325, 0],
    direction: [-1, 0.25, 0.55],
    radius: 190,
    company: ["camshafts", "timing-chain", "head"],
  },
  cooling: {
    target: [-420, 155, 20],
    direction: [-0.85, 0.28, 0.85],
    radius: 325,
    company: ["block", "head", "vanos"],
  },
  breathing: {
    target: [-85, 165, 112],
    direction: [-0.45, 0.28, 1],
    radius: 260,
    company: ["block", "valve-cover", "oil-pan"],
  },
  "intake-fuel": {
    target: [-35, 225, 165],
    direction: [-0.45, 0.3, 1],
    radius: 320,
    company: ["head", "breathing", "valve-cover"],
  },
  "oil-circuit": {
    target: [-200, 35, 65],
    direction: [-0.65, 0.22, 1],
    radius: 270,
    company: ["block", "crankshaft", "oil-pan"],
  },
  exhaust: {
    target: [25, 175, -145],
    direction: [-0.45, 0.25, -1],
    radius: 315,
    company: ["head", "block"],
  },
  "front-end": {
    target: [-345, 78, 8],
    direction: [-1, 0.16, 0.38],
    radius: 270,
    company: ["crankshaft", "block", "cooling"],
  },
  "back-end": {
    target: [345, 16, 0],
    direction: [0.92, 0.25, 0.65],
    radius: 235,
    company: ["crankshaft", "block"],
  },
};
