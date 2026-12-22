import { Schema } from "effect";
import type { SourceId } from "./sources";

export const PartId = Schema.Literals([
  "oil-pan",
  "crankshaft",
  "rods",
  "pistons",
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
]);
export type PartId = typeof PartId.Type;

export type Evidence = SourceId | "practice";

export type Note = {
  readonly title: string;
  readonly text: string;
  readonly evidence: Evidence;
};

export type ToolKind = "BMW special" | "Specialist" | "Ordinary" | "Consumable";

export type Tool = {
  readonly name: string;
  readonly spec?: string;
  readonly kind: ToolKind;
  readonly purpose: string;
  readonly evidence: Evidence;
};

export type Spare = {
  readonly name: string;
  readonly number: string;
  readonly quantity: string;
  readonly note?: string;
  readonly source: SourceId;
};

export type Part = {
  readonly id: PartId;
  readonly name: string;
  readonly summary: string;
  readonly job: ReadonlyArray<string>;
  readonly tryThis: string;
  readonly seal?: string;
  readonly failures: ReadonlyArray<Note>;
  readonly refit: ReadonlyArray<Note>;
  readonly tools: ReadonlyArray<Tool>;
  readonly spares: ReadonlyArray<Spare>;
  readonly sources: ReadonlyArray<SourceId>;
};
