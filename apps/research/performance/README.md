# Research performance evidence

Keep before/after lab measurements alongside the code. The collector runs in the
owner's existing browser. Collection is explicit and never exports telemetry.

## Capture

Open `/m54?profile=1` in a visible Mac browser tab. The development-only profiler
measures model updates and CPU render submission. Named scenarios select B22,
20 rpm, cutaway/explosion state, reset the overview camera and start a repeatable
40-degree clock after warm-up. Normal playback resumes after collection.

From `apps/research`:

```sh
bun run perf:capture \
  --tab TAB_ID \
  --label before-1 \
  --device macbook-pro \
  --browser ardia \
  --implementation threejs-typescript \
  --scenario m54-cutaway \
  --hz 120
```

The default sample is 12 seconds after a 2-second warm-up, one 720-degree cycle
at 20 rpm. Scenarios are `m54-cutaway`, `m54-solid`, `m54-exploded`, and `passive`.
The first three require the whole-engine overview and an enabled profiler.
`passive` leaves page controls alone, for other studies.
`--hz` is the explicitly
chosen frame budget, not an automatically measured display refresh rate.
For a remote Mac, add `--host "$RESEARCH_BROWSER_HOST"` and
`--browse "$RESEARCH_BROWSE_BIN"`, pointing to its existing browse CLI.
Labels and device/browser names are supplied by the operator.

Repeat each scenario at least three times. Use distinct labels. Records are
written to `runs/<timestamp>-<label>.json` with raw samples, summaries, source
revision, dirty state and a hash of the capture harness. Hidden tabs, resizing,
navigation, changed M54 settings, truncated samples and empty runs invalidate
the capture. Invalid records are retained, but the command exits unsuccessfully.

Match viewport, DPR, camera framing, geometry, playback speed, variant and controls
before comparing results. Stage snapshots record camera position/target and render
counters; camera motion invalidates the run. Do not mix development-server and
built-app measurements. The M54 profiler is deliberately disabled in production builds.

Compare repeat groups automatically:

```sh
bun run perf:compare runs/BEFORE_1.json runs/BEFORE_2.json runs/BEFORE_3.json -- \
  runs/AFTER_1.json runs/AFTER_2.json runs/AFTER_3.json
```

The command rejects invalid records, fewer than three runs per group and mismatched
device/browser/scenario/sampling/camera/settings/environment. It reports distributions
of per-run summaries, not pooled frames or an automatic speedup claim.
Version 1 records below remain historical rAF-only evidence, not stage-profile comparisons.
The browser collector is built with Bun, not serialized using function `.toString()`.

## What the numbers mean

| Measurement                        | Meaning and limit                                                                                                              |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Frame-interval p50/p95/p99/max     | Timing between browser animation callbacks, not GPU execution or proof that the application rendered each callback.            |
| rAF cadence                        | Animation callbacks per second, not rendered FPS.                                                                              |
| Slow intervals                     | Intervals longer than 1.5 times the chosen frame budget, not an exact dropped-frame count.                                     |
| Long tasks / long animation frames | Counts and durations within the sampling window. Unsupported APIs are `null`; supported APIs with no events have a zero count. |
| Navigation / FCP                   | Timings for this document load, not repeated cold-load percentiles or engine-ready time.                                       |
| Resource bytes                     | Sizes exposed by Resource Timing. Cached/cross-origin entries can report zero; these are not bundle-size measurements.         |
| CPU simulation                     | Model turn/explosion/gas updates, not all main-thread application work.                                                        |
| CPU render submission              | Synchronous `renderer.render()` duration, not GPU execution.                                                                   |
| Render counters                    | Actual submitted frames, draw calls, triangles and renderer geometry/texture counts. Counts are not memory bytes.              |
| GPU / heap                         | Unavailable. Missing values are never reported as zero.                                                                        |

These are foreground desktop lab measurements, not phone results, production
real-user monitoring or evidence that Blood outperforms TypeScript. No automatic
regression threshold is set before establishing normal run-to-run variation.

The baseline scene should be the whole interactive engine. An isolated component
or offline render is a different workload and cannot replace that baseline.

## Initial M54 baseline, 27 December 2026

Three foreground Ardia/Mac development runs of the complete existing engine:
B22, Crawl (6 rpm), default overview camera, cutaway on, explosion zero,
1237 × 889 viewport, DPR 2, a 120 Hz target budget. Each run sampled 10 seconds
after a 2-second warm-up. Raw records include the revision and dirty state.

| Run                                                            | Frame interval p50 | p95     | Maximum | Long tasks | Long animation frames |
| -------------------------------------------------------------- | ------------------ | ------- | ------- | ---------- | --------------------- |
| [1](runs/2026-12-27T06-46-08.958Z-m54-threejs-overview-1.json) | 8.3 ms             | 9.3 ms  | 9.4 ms  | 0          | 0                     |
| [2](runs/2026-12-27T06-46-21.828Z-m54-threejs-overview-2.json) | 8.3 ms             | 16.7 ms | 75.0 ms | 4          | 5                     |
| [3](runs/2026-12-27T06-46-34.683Z-m54-threejs-overview-3.json) | 8.3 ms             | 9.1 ms  | 9.4 ms  | 0          | 0                     |

Run 2 is retained, not discarded as noise. Its stalls are observed but not
attributed to a cause. These results establish a starting point, not an
implementation comparison or a rendered-FPS claim.

## Instrumented geometry pass, 27 December 2026

All six comparison records use the complete B22 overview, `m54-cutaway`, 20 rpm,
12 seconds after a 2-second warm-up, 1237 × 889, DPR 2 and a 120 Hz budget.
The comparison command confirmed matching camera/settings/environment.

| Group             | Per-run frame interval p95 | Per-run CPU submission p95 | Draw calls | Triangles |
| ----------------- | -------------------------- | -------------------------- | ---------- | --------- |
| Before geometry   | 9.2 / 9.3 / 9.2 ms         | 1.8 / 1.7 / 1.8 ms         | 339        | 318,740   |
| Verified geometry | 9.3 / 9.0 / 8.9 ms         | 6.2 / 2.7 / 2.7 ms         | 348        | 357,080   |

Raw comparison groups: `runs/*before-geometry-*.json` and
`runs/*verified-geometry-*.json`. Geometry detail increased submission cost.
Similar frame cadence does not establish a performance improvement.
The first verified run includes two long tasks and three long animation frames;
the other two have none.

Three intermediate `after-geometry` runs are also retained. Their frame-interval
p95 values were 32.7 / 16.7 / 9.9 ms, with large stalls in the first two.
They precede the final sump/pickup clearance correction, so are not silently
substituted into the verified group. A further `final-geometry` group
(10.0 / 9.8 / 9.7 ms p95) precedes removal of a duplicate coincident head rail.
All records remain available. No stall cause or warm-up explanation is proven.
GPU time and heap bytes remain unavailable.

## Gasket and ignition-access correction

Three `gasket-ignition` runs repeat the same whole-engine overview conditions.
`perf:compare` accepted them against the three `verified-geometry` records.

| Group                     | Median of per-run frame p95 | Median of per-run CPU submission p95 | Draw calls | Triangles |
| ------------------------- | --------------------------- | ------------------------------------ | ---------- | --------- |
| Before access corrections | 9.0 ms                      | 2.7 ms                               | 348        | 357,080   |
| After access corrections  | 9.3 ms                      | 6.2 ms                               | 352        | 383,076   |

Raw records: `runs/*gasket-ignition-*.json`. Extra geometry and retained stalls
are not a speedup. These overview measurements do not measure the separate
static gasket/coil inspection workload, and do not establish the cause of
run-to-run CPU timing differences. GPU and heap measurements remain unavailable.

## Whole-engine accuracy pass

Three `whole-engine-accuracy` runs repeat the same `m54-cutaway` whole-engine
overview conditions (B22, 20 rpm, 12 seconds after 2-second warm-up, 1237 × 889,
DPR 2, 120 Hz budget). `perf:compare` accepted them against the three
`gasket-ignition` baseline records.

| Group                        | Median of per-run frame p95 | Median of per-run CPU submission p95 | Draw calls | Triangles |
| ---------------------------- | --------------------------- | ------------------------------------ | ---------- | --------- |
| Before whole-engine accuracy | 9.3 ms                      | 6.2 ms                               | 352        | 383,076   |
| After whole-engine accuracy  | 9.3 ms                      | 5.5 ms                               | 353        | 395,896   |

Per-run frame-interval p95 values were `9.3 / 9.3 / 9.1 ms` and CPU render
submission p95 values were `6.7 / 5.5 / 2.1 ms` (runs 1 and 2 include 3 and 1
long tasks respectively; run 3 has 0). Raw records:
`runs/*whole-engine-accuracy-*.json`. Merged geometry kept draw calls at +1 and
triangles at +3.3%; per-run variation does not establish a speedup, and GPU
execution time and heap bytes remain unavailable.

Following the subsequent organic-silhouette loft/oval-sweep pass (curved runner
lobes, rounded-end plenum, forward-sloping VANOS valve-cover dome, tapered front
timing chest and lofted E46 oil pan), one initial capture
(`runs/2026-12-27T12-01-59.995Z-whole-engine-v3-1.json`) recorded `352` draw
calls, `401,770` triangles, `9.0 ms` frame-interval p95 and `1.8 ms` CPU
submission p95 (`0` long tasks), and is retained as invalid because the live
browser camera orbited during the 12-second window while tab `1183719281` was
actively being inspected. The independent verification below completes the
previously missing valid repeat group.

## Independent final v3 verification

Three `reviewer-final-v3` captures include the final correction that joins the
sump ribs to its curved shell. The comparator accepted all three against the
three `whole-engine-accuracy` captures. Both groups use the visible Mac browser,
development build, B22, 20 rpm, cutaway overview, zero explosion, 1237 × 889
viewport, DPR 2, two-second warm-up and twelve-second sample at a 120 Hz budget.

| Group | Median of per-run frame p95 | Median of per-run CPU submission p95 | Draw calls | Triangles |
| --- | --- | --- | --- | --- |
| Initial whole-engine pass | 9.3 ms | 5.5 ms | 353 | 395,896 |
| Reviewed curved-shell pass | 9.2 ms | 4.6 ms | 353 | 402,218 |

Raw records: `runs/*reviewer-final-v3-*.json`. The invalid capture above remains
excluded. Intermediate `reviewer-clean-v3` captures predate the sump-rib
correction. These results do not establish a speedup or GPU performance. Stalls
remain in the raw samples; GPU execution and heap measurements remain unavailable.
