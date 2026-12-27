import { Schema } from "effect";
import { PerformanceCapture } from "./capture-schema";
import { summarizeCapture, summarizeSamples } from "./summarize";

export const PerformanceRecord = Schema.Struct({
  label: Schema.String,
  device: Schema.String,
  browser: Schema.String,
  scenario: Schema.String,
  sampling: Schema.Struct({
    targetHz: Schema.Number,
    requestedDurationMs: Schema.Number,
    warmupMs: Schema.Number,
  }),
  capture: PerformanceCapture,
});
export type PerformanceRecord = typeof PerformanceRecord.Type;

function conditions(record: PerformanceRecord) {
  const { capture } = record;
  const stage = capture.stage.first;
  return JSON.stringify({
    device: record.device,
    browser: record.browser,
    scenario: record.scenario,
    sampling: record.sampling,
    path: capture.path,
    mode: capture.mode,
    environment: capture.environment,
    stage:
      stage === null
        ? null
        : {
            variant: stage.variant,
            part: stage.part,
            playing: stage.playing,
            rpm: stage.rpm,
            cutaway: stage.cutaway,
            explode: stage.explode,
            cameraPosition: stage.cameraPosition,
            cameraTarget: stage.cameraTarget,
          },
  });
}

export function compareRuns(
  before: ReadonlyArray<PerformanceRecord>,
  after: ReadonlyArray<PerformanceRecord>,
) {
  if (before.length < 3 || after.length < 3) {
    throw new Error("Provide at least three runs per group");
  }
  const reference = before[0];
  if (reference === undefined) {
    throw new Error("Missing reference run");
  }
  for (const record of [...before, ...after]) {
    if (!summarizeCapture(record.capture, record.sampling.targetHz).valid) {
      throw new Error(`Invalid run: ${record.label}`);
    }
    if (conditions(record) !== conditions(reference)) {
      throw new Error(`Non-comparable conditions: ${record.label}`);
    }
  }
  const group = (records: ReadonlyArray<PerformanceRecord>) => {
    const summaries = records.map((record) =>
      summarizeCapture(record.capture, record.sampling.targetHz),
    );
    return {
      frameP95Ms: summarizeSamples(
        summaries.flatMap((summary) => summary.frameIntervalMs?.p95 ?? []),
      ),
      simulationP95Ms: summarizeSamples(
        summaries.flatMap((summary) => summary.cpuSimulationMs?.p95 ?? []),
      ),
      submissionP95Ms: summarizeSamples(
        summaries.flatMap((summary) => summary.cpuRenderSubmissionMs?.p95 ?? []),
      ),
      slowIntervalRatios: summarizeSamples(
        summaries.flatMap((summary) => summary.slowIntervalRatio ?? []),
      ),
      drawCalls: summaries.map((summary) => summary.drawCalls),
      triangles: summaries.map((summary) => summary.triangles),
    };
  };
  return {
    before: group(before),
    after: group(after),
    interpretation: "Distributions of per-run summaries, not pooled frames or proof of causality.",
  };
}
