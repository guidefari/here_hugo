import { coreParts } from "./parts-core";
import type { Part, PartId } from "./part-types";

export { PartId } from "./part-types";
export type { Evidence, Note, Part, Spare, Tool, ToolKind } from "./part-types";

export const parts: ReadonlyArray<Part> = [...coreParts];

export const engineHref = "/m54/";
export const partHref = (id: PartId) => `${engineHref}${id}/`;
export const isEnginePath = (path: string) => path === "/m54" || path.startsWith(engineHref);

export type EngineSelection =
  | { readonly _tag: "Overview" }
  | { readonly _tag: "Part"; readonly part: Part; readonly index: number }
  | { readonly _tag: "Missing" };

export function engineSelection(path: string): EngineSelection {
  const slug = path.replace(/^\/m54\/?/, "").replace(/\/$/, "");
  if (slug === "") {
    return { _tag: "Overview" };
  }
  const index = parts.findIndex(({ id }) => id === slug);
  const part = parts[index];
  return part ? { _tag: "Part", part, index } : { _tag: "Missing" };
}

export const nextChapters: ReadonlyArray<{ readonly name: string; readonly question: string }> = [
  {
    name: "Ignition",
    question:
      "Six coils, six plugs, and the crank, cam and knock sensors that decide when to spark.",
  },
  { name: "VANOS", question: "How oil pressure twists both camshafts while they are turning." },
  {
    name: "Cooling",
    question:
      "Water pump, map-controlled thermostat, expansion tank, and why this system ends M54s.",
  },
  {
    name: "Crankcase breathing",
    question: "The hidden cause behind leaks, oil burning, smoke and rough idle.",
  },
  {
    name: "Intake and fuel",
    question: "Manifold, DISA flap, electronic throttle, injectors and vacuum leaks.",
  },
  {
    name: "Oil circuit",
    question: "From the sump pickup through the filter housing to the last cam bearing.",
  },
  {
    name: "Exhaust",
    question:
      "Twin manifolds with built-in catalysts, heat-shield gaskets and four oxygen sensors.",
  },
  {
    name: "Front of the engine",
    question: "Timing case, belts, tensioners, alternator, power steering and air conditioning.",
  },
  {
    name: "Back of the engine",
    question: "Rear main seal, dual-mass flywheel, self-adjusting clutch and pilot bearing.",
  },
];

export function engineTitle(path: string): string {
  const selection = engineSelection(path);
  const name = selection._tag === "Part" ? `${selection.part.name}, BMW M54` : "Inside the BMW M54";
  return `${name} | Guide Fari Research`;
}
