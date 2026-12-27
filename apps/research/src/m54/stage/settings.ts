import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { VariantId } from "../engine";
import { PartId } from "../parts";

export const Inspection = Schema.Literals(["Assembled", "CoverGasket", "Coils"]);
export type Inspection = typeof Inspection.Type;

export const StageSettings = Schema.Struct({
  part: Schema.NullOr(PartId),
  variant: VariantId,
  crank: Schema.Number,
  playing: Schema.Boolean,
  rpm: Schema.Number,
  explode: Schema.Number,
  cutaway: Schema.Boolean,
  inspection: Inspection,
});
export type StageSettings = typeof StageSettings.Type;

export const StageReport = UiSchema.TaggedEnum({
  Ready: { reducedMotion: Schema.Boolean },
  Turned: { crank: Schema.Number },
  Picked: { part: PartId },
  Unavailable: {},
});
export type StageReport = typeof StageReport.Type;
