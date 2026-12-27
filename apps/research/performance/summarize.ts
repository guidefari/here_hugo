import type { PerformanceCapture } from "./capture-schema";

export function summarizeSamples(values: ReadonlyArray<number>) {
  if (values.length === 0) {
    return null;
  }
  if (values.some((value) => !Number.isFinite(value) || value < 0)) {
    throw new Error("Performance samples must be finite and non-negative");
  }
  const sorted = [...values].sort((left, right) => left - right);
  const percentile = (fraction: number) => sorted[Math.ceil(sorted.length * fraction) - 1] ?? null;
  return {
    count: values.length,
    mean: values.reduce((total, value) => total + value, 0) / values.length,
    p50: percentile(0.5),
    p95: percentile(0.95),
    p99: percentile(0.99),
    max: sorted.at(-1) ?? null,
  };
}

export function summarizeCapture(capture: PerformanceCapture, targetHz: number) {
  if (!Number.isFinite(targetHz) || targetHz <= 0) {
    throw new Error("Target refresh rate must be positive and finite");
  }
  const frameIntervalMs = summarizeSamples(capture.frameIntervalsMs);
  const slowIntervalThresholdMs = (1000 / targetHz) * 1.5;
  const slowIntervals = capture.frameIntervalsMs.filter(
    (interval) => interval > slowIntervalThresholdMs,
  ).length;
  const studyUnchanged = JSON.stringify(capture.studyBefore) === JSON.stringify(capture.studyAfter);
  const { first, last } = capture.stage;
  const stageReady =
    first !== null &&
    last !== null &&
    first.deterministicClock &&
    last.deterministicClock &&
    capture.stage.simulationMs.length > 0 &&
    capture.stage.simulationMs.length === capture.stage.renderSubmissionMs.length &&
    JSON.stringify([
      first.implementation,
      first.variant,
      first.part,
      first.playing,
      first.rpm,
      first.cutaway,
      first.explode,
    ]) ===
      JSON.stringify([
        last.implementation,
        last.variant,
        last.part,
        last.playing,
        last.rpm,
        last.cutaway,
        last.explode,
      ]);
  const cameraStable =
    first === null ||
    last === null ||
    JSON.stringify([first.cameraPosition, first.cameraTarget]) ===
      JSON.stringify([last.cameraPosition, last.cameraTarget]);
  return {
    valid:
      capture.visibleAtEnd &&
      capture.visibilityChanges === 0 &&
      capture.resizeEvents === 0 &&
      !capture.pathChanged &&
      !capture.truncated &&
      studyUnchanged &&
      cameraStable &&
      frameIntervalMs !== null &&
      (!capture.path.startsWith("/m54") || stageReady),
    frameIntervalMs,
    rafCadenceFps:
      frameIntervalMs !== null && frameIntervalMs.mean > 0 ? 1000 / frameIntervalMs.mean : null,
    slowIntervalThresholdMs,
    slowIntervals,
    slowIntervalRatio: frameIntervalMs === null ? null : slowIntervals / frameIntervalMs.count,
    longTaskMs: capture.longTasksMs === null ? null : summarizeSamples(capture.longTasksMs),
    longTaskCount: capture.longTasksMs?.length ?? null,
    longAnimationFrameMs:
      capture.longAnimationFramesMs === null
        ? null
        : summarizeSamples(capture.longAnimationFramesMs),
    longAnimationFrameCount: capture.longAnimationFramesMs?.length ?? null,
    cpuSimulationMs: summarizeSamples(capture.stage.simulationMs),
    cpuRenderSubmissionMs: summarizeSamples(capture.stage.renderSubmissionMs),
    renderedFrames: last === null ? null : capture.stage.renderSubmissionMs.length,
    drawCalls: last?.drawCalls ?? null,
    triangles: last?.triangles ?? null,
    geometries: last?.geometries ?? null,
    textures: last?.textures ?? null,
    gpuFrameMs: null,
    heapBytes: null,
  };
}
