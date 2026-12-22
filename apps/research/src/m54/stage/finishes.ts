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
  gasket: { color: "#e8703a", metalness: 0.05, roughness: 0.6 },
} as const;

export type Finish = keyof typeof finishes;
const opacities = { Solid: 1, Company: 0.34, Ghost: 0.08 } as const;
export type Prominence = keyof typeof opacities;

type Entry = { readonly part: PartId; readonly material: MeshStandardMaterial };

export function createFinishes(clip: Plane) {
  const entries = new Map<string, Entry>();

  const finish = (part: PartId, name: Finish, cut = false) => {
    const key = `${part}/${name}/${cut}`;
    const existing = entries.get(key);
    if (existing) {
      return existing.material;
    }
    const material = new MeshStandardMaterial({
      ...finishes[name],
      side: cut ? DoubleSide : FrontSide,
    });
    material.userData = { cut };
    entries.set(key, { part, material });
    return material;
  };

  const setCutaway = (on: boolean) => {
    for (const { material } of entries.values()) {
      const planes = on && material.userData["cut"] === true ? [clip] : [];
      material.clippingPlanes = planes;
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
