import { describe, expect, it } from "vitest";
import { PerformanceCapture } from "./capture-schema";
import { compareRuns } from "./compare";
import { summarizeCapture, summarizeSamples } from "./summarize";
import { Schema } from "effect";

const capture = Schema.decodeUnknownSync(PerformanceCapture)({
  path: "/reports/test/",
  mode: "development",
  environment: {
    userAgent: "test-browser",
    viewportWidth: 1280,
    viewportHeight: 800,
    devicePixelRatio: 2,
    hardwareConcurrency: 8,
    reducedMotion: false,
  },
  measuredMs: 1000,
  frameIntervalsMs: [16, 16, 18, 40],
  longTasksMs: [],
  longAnimationFramesMs: [],
  stage: { simulationMs: [], renderSubmissionMs: [], first: null, last: null },
  navigation: {
    type: "navigate",
    domContentLoadedMs: 100,
    loadMs: 200,
    firstContentfulPaintMs: 120,
  },
  resources: {
    count: 1,
    entriesWithBodySizes: 1,
    transferBytes: 100,
    encodedBodyBytes: 100,
    scriptEncodedBodyBytes: 100,
    wasmEncodedBodyBytes: 0,
  },
  studyBefore: null,
  studyAfter: null,
  crankBefore: null,
  crankAfter: null,
  visibilityChanges: 0,
  resizeEvents: 0,
  visibleAtEnd: true,
  pathChanged: false,
  truncated: false,
});

describe("performance evidence", () => {
  it("compares repeat groups and rejects incompatible or invalid evidence", () => {
    const record = {
      label: "test",
      device: "mac",
      browser: "ardia",
      scenario: "passive",
      sampling: { targetHz: 60, requestedDurationMs: 1000, warmupMs: 2000 },
      capture,
    };
    const runs = [record, record, record];
    expect(compareRuns(runs, runs).before.frameP95Ms?.p50).toBe(40);
    expect(() => compareRuns([record], runs)).toThrow("at least three");
    expect(() => compareRuns(runs, [...runs, { ...record, device: "phone" }])).toThrow(
      "Non-comparable",
    );
    expect(() =>
      compareRuns(runs, [
        ...runs,
        {
          ...record,
          capture: { ...capture, visibilityChanges: 1 },
        },
      ]),
    ).toThrow("Invalid run");
  });
  it("reports nearest-rank percentiles without mutating samples", () => {
    const samples = [40, 16, 18, 16];
    expect(summarizeSamples(samples)).toEqual({
      count: 4,
      mean: 22.5,
      p50: 16,
      p95: 40,
      p99: 40,
      max: 40,
    });
    expect(samples).toEqual([40, 16, 18, 16]);
  });

  it("does not turn missing measurements into zero", () => {
    expect(summarizeSamples([])).toBeNull();
    const summary = summarizeCapture({ ...capture, longTasksMs: null }, 60);
    expect(summary.longTaskCount).toBeNull();
    expect(summary.cpuSimulationMs).toBeNull();
    expect(summary.gpuFrameMs).toBeNull();
    expect(summary.heapBytes).toBeNull();
    expect(summarizeCapture(capture, 60).longTaskCount).toBe(0);
  });

  it("rejects non-finite samples and invalid target rates", () => {
    expect(() => summarizeSamples([Number.NaN])).toThrow();
    expect(() => summarizeSamples([-1])).toThrow();
    expect(() => summarizeCapture(capture, 0)).toThrow();
  });

  it("requires explicit nullable keys and rejects undefined or mistyped samples", () => {
    const decode = Schema.decodeUnknownSync(PerformanceCapture);
    const { studyBefore: omitted, ...missingStudy } = capture;
    expect(omitted).toBeNull();
    expect(() => decode(missingStudy)).toThrow();
    expect(() => decode({ ...capture, studyBefore: undefined })).toThrow();
    expect(() => decode({ ...capture, frameIntervalsMs: ["16"] })).toThrow();
    expect(decode({ ...capture, studyBefore: null }).studyBefore).toBeNull();
  });

  it("counts slow intervals without calling them dropped frames", () => {
    const summary = summarizeCapture(capture, 60);
    expect(summary.valid).toBe(true);
    expect(summary.slowIntervals).toBe(1);
    expect(summary.slowIntervalRatio).toBe(0.25);
    expect(summary.rafCadenceFps).toBeCloseTo(44.444);
  });

  it("invalidates hidden, navigated, truncated and empty runs", () => {
    expect(summarizeCapture({ ...capture, visibleAtEnd: false }, 60).valid).toBe(false);
    expect(summarizeCapture({ ...capture, visibilityChanges: 1 }, 60).valid).toBe(false);
    expect(summarizeCapture({ ...capture, resizeEvents: 1 }, 60).valid).toBe(false);
    expect(summarizeCapture({ ...capture, pathChanged: true }, 60).valid).toBe(false);
    expect(summarizeCapture({ ...capture, truncated: true }, 60).valid).toBe(false);
    expect(summarizeCapture({ ...capture, frameIntervalsMs: [] }, 60).valid).toBe(false);
  });

  it("invalidates study setting changes but allows crank motion", () => {
    const study = {
      variant: "B22",
      playing: true,
      speed: "Crawl",
      cutaway: true,
      explode: "0",
    };
    expect(
      summarizeCapture(
        {
          ...capture,
          studyBefore: study,
          studyAfter: study,
          crankBefore: "0",
          crankAfter: "120",
        },
        60,
      ).valid,
    ).toBe(true);
    expect(
      summarizeCapture(
        {
          ...capture,
          studyBefore: study,
          studyAfter: { ...study, cutaway: false },
        },
        60,
      ).valid,
    ).toBe(false);
  });

  it("requires actual deterministic stage measurements for M54 comparisons", () => {
    expect(summarizeCapture({ ...capture, path: "/m54/" }, 120).valid).toBe(false);
    const snapshot = {
      implementation: "threejs-typescript",
      deterministicClock: true,
      variant: "B22",
      part: null,
      playing: true,
      rpm: 20,
      cutaway: true,
      explode: 0,
      crank: 40,
      frameId: 1,
      drawCalls: 200,
      triangles: 100_000,
      geometries: 100,
      textures: 1,
      cameraPosition: [-100, 200, 1000],
      cameraTarget: [0, 100, 0],
    };
    const measured = {
      ...capture,
      path: "/m54/",
      stage: {
        simulationMs: [0.1],
        renderSubmissionMs: [1.2],
        first: snapshot,
        last: snapshot,
      },
    };
    expect(summarizeCapture(measured, 120).valid).toBe(true);
    expect(
      summarizeCapture(
        {
          ...measured,
          stage: {
            ...measured.stage,
            last: { ...snapshot, cameraPosition: [0, 0, 1000] },
          },
        },
        120,
      ).valid,
    ).toBe(false);
    expect(summarizeCapture(measured, 120).cpuSimulationMs?.p95).toBe(0.1);
    expect(summarizeCapture(measured, 120).cpuRenderSubmissionMs?.p95).toBe(1.2);
    expect(summarizeCapture(measured, 120).drawCalls).toBe(200);
  });
});
