import { Schema } from "effect";

const StudyState = Schema.Struct({
  variant: Schema.NullOr(Schema.String),
  playing: Schema.Boolean,
  speed: Schema.NullOr(Schema.String),
  cutaway: Schema.Boolean,
  explode: Schema.NullOr(Schema.String),
});

export const StageSnapshot = Schema.Struct({
  implementation: Schema.String,
  deterministicClock: Schema.Boolean,
  variant: Schema.String,
  part: Schema.NullOr(Schema.String),
  playing: Schema.Boolean,
  rpm: Schema.Number,
  cutaway: Schema.Boolean,
  explode: Schema.Number,
  crank: Schema.Number,
  frameId: Schema.Number,
  drawCalls: Schema.Number,
  triangles: Schema.Number,
  geometries: Schema.Number,
  textures: Schema.Number,
  cameraPosition: Schema.Array(Schema.Number),
  cameraTarget: Schema.Array(Schema.Number),
});

export type StageSnapshot = typeof StageSnapshot.Type;

export const PerformanceCapture = Schema.Struct({
  path: Schema.String,
  mode: Schema.Literals(["development", "built"]),
  environment: Schema.Struct({
    userAgent: Schema.String,
    viewportWidth: Schema.Number,
    viewportHeight: Schema.Number,
    devicePixelRatio: Schema.Number,
    hardwareConcurrency: Schema.Number,
    reducedMotion: Schema.Boolean,
  }),
  measuredMs: Schema.Number,
  frameIntervalsMs: Schema.Array(Schema.Number),
  longTasksMs: Schema.NullOr(Schema.Array(Schema.Number)),
  longAnimationFramesMs: Schema.NullOr(Schema.Array(Schema.Number)),
  stage: Schema.Struct({
    simulationMs: Schema.Array(Schema.Number),
    renderSubmissionMs: Schema.Array(Schema.Number),
    first: Schema.NullOr(StageSnapshot),
    last: Schema.NullOr(StageSnapshot),
  }),
  navigation: Schema.Struct({
    type: Schema.NullOr(Schema.String),
    domContentLoadedMs: Schema.NullOr(Schema.Number),
    loadMs: Schema.NullOr(Schema.Number),
    firstContentfulPaintMs: Schema.NullOr(Schema.Number),
  }),
  resources: Schema.Struct({
    count: Schema.Number,
    entriesWithBodySizes: Schema.Number,
    transferBytes: Schema.Number,
    encodedBodyBytes: Schema.Number,
    scriptEncodedBodyBytes: Schema.Number,
    wasmEncodedBodyBytes: Schema.Number,
  }),
  studyBefore: Schema.NullOr(StudyState),
  studyAfter: Schema.NullOr(StudyState),
  crankBefore: Schema.NullOr(Schema.String),
  crankAfter: Schema.NullOr(Schema.String),
  visibilityChanges: Schema.Number,
  resizeEvents: Schema.Number,
  visibleAtEnd: Schema.Boolean,
  pathChanged: Schema.Boolean,
  truncated: Schema.Boolean,
});

export type PerformanceCapture = typeof PerformanceCapture.Type;
