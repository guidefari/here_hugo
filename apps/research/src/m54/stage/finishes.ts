import { DoubleSide, FrontSide, MeshStandardMaterial } from "three";
import type { Plane } from "three";
import type { PartId } from "../parts";

export const strokeColours = {
  Intake: "#4f9ddb",
  Compression: "#e0b13a",
  Power: "#e2502f",
  Exhaust: "#8d8a86",
} as const;

const finishes = {
  aluminium: { color: "#959ca1", metalness: 0.72, roughness: 0.46 },
  iron: { color: "#6f7376", metalness: 0.7, roughness: 0.5 },
  steel: { color: "#a9b0b5", metalness: 0.9, roughness: 0.28 },
  forged: { color: "#83898e", metalness: 0.8, roughness: 0.42 },
  dark: { color: "#3a3e42", metalness: 0.5, roughness: 0.5 },
  graphite: { color: "#4c5054", metalness: 0.35, roughness: 0.7 },
  plastic: { color: "#23272b", metalness: 0.05, roughness: 0.55 },
  rubber: { color: "#1b1e21", metalness: 0.04, roughness: 0.8 },
  gasket: { color: "#e8703a", metalness: 0.05, roughness: 0.6 },
  ceramic: { color: "#e6e4dd", metalness: 0.06, roughness: 0.28 },
  copper: { color: "#c27d48", metalness: 0.84, roughness: 0.34 },
  brass: { color: "#bfa04c", metalness: 0.82, roughness: 0.36 },
  exhaust: { color: "#7f6c5c", metalness: 0.66, roughness: 0.54 },
  coolant: { color: "#3e88b8", metalness: 0.1, roughness: 0.35 },
  dipstick: { color: "#b6342a", metalness: 0.08, roughness: 0.45 },
} as const;

export type Finish = keyof typeof finishes;
export type CutMode = boolean | "Unfocused";
const opacities = { Solid: 1, Company: 0.34, Ghost: 0.08 } as const;
export type Prominence = keyof typeof opacities;

type Entry = {
  readonly part: PartId;
  readonly cut: CutMode;
  readonly material: MeshStandardMaterial;
};

export function createFinishes(clip: Plane) {
  const entries = new Map<string, Entry>();

  const finish = (part: PartId, name: Finish, cut: CutMode = false) => {
    const key = `${part}/${name}/${String(cut)}`;
    const existing = entries.get(key);
    if (existing) {
      return existing.material;
    }
    const material = new MeshStandardMaterial({
      ...finishes[name],
      side: cut !== false ? DoubleSide : FrontSide,
    });
    entries.set(key, { part, cut, material });
    return material;
  };

  const setCutaway = (on: boolean, activePart: PartId | null = null) => {
    for (const { part, cut, material } of entries.values()) {
      const active = cut === true || (cut === "Unfocused" && part !== activePart);
      material.clippingPlanes = on && active ? [clip] : [];
      material.needsUpdate = true;
    }
  };

  const setProminence = (prominence: (part: PartId) => Prominence) => {
    for (const { part, material } of entries.values()) {
      const level = prominence(part);
      material.transparent = level !== "Solid";
      material.opacity = opacities[level];
      material.depthWrite = level !== "Ghost";
      material.needsUpdate = true;
    }
  };

  const dispose = () => {
    for (const { material } of entries.values()) {
      material.dispose();
    }
    entries.clear();
  };

  return { finish, setCutaway, setProminence, dispose };
}

export type Finishes = ReturnType<typeof createFinishes>;
