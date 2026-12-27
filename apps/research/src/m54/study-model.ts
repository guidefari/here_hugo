import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { VariantId } from "./engine";
import { PartId } from "./parts";
import { StageReport } from "./stage/settings";

export const speeds = [
  { rpm: 6, label: "Crawl" },
  { rpm: 20, label: "Slow" },
  { rpm: 70, label: "Quick" },
] as const;

export const StudyModel = Schema.Struct({
  stage: Schema.Literals(["Loading", "Ready", "Unavailable"]),
  variant: VariantId,
  crank: Schema.Number,
  playing: Schema.Boolean,
  rpm: Schema.Number,
  explode: Schema.Number,
  cutaway: Schema.Boolean,
  inspectionOpen: Schema.Boolean,
});
export type StudyModel = typeof StudyModel.Type;

export const StudyMessage = UiSchema.TaggedEnum({
  ReportedStage: { report: StageReport },
  ChangedCrank: { crank: Schema.Number },
  ChangedExplode: { explode: Schema.Number },
  ClickedPlay: {},
  ClickedSpeed: { rpm: Schema.Number },
  ClickedCutaway: {},
  ClickedVariant: { variant: VariantId },
  ClickedInspection: {},
});
export type StudyMessage = typeof StudyMessage.Type;

export const StudyEvents = UiSchema.TaggedEnum({
  ChosePart: { part: PartId },
});
