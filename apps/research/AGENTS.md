# Research authoring

- Research uses Effect UI. Keep init/update/view pure, express side effects as
  Commands or Mounts, and keep runtime boot in `src/research-entry.ts`.
- GPU experiments under `src/gpu/` retain their Foldkit runtime and rendering
  code. The shared entry loads only the runtime for the requested path.
- Use `effect/ui`, `effect/ui/html`, and `effect/ui/kit` from the pinned Effect
  release. Keep Effect and UI DevTools on the same version. The
  development inspector is loopback-only, with dispatch and WebMCP disabled.

- Use the repository's `research` skill for primary-source investigation.
- Load `show-me` when writing or substantially updating reports. Include a small
  visual that explains the mechanism, ownership boundary, or comparison better
  than prose alone. See `.agents/skills/research/SKILL.md` at the repository root.
- Keep visuals beside the relevant text, use the shared theme, and verify mobile
  layouts and light/dark modes. Text diagrams and semantic HTML figures work
  without adding a diagram renderer.
- Preserve evidence cutoffs, citations, limitations, and agent attribution.
- Research posts are non-draft unless the user explicitly requests a draft.
- Keep the homepage exhaustive: link every non-draft report, source note,
  experiment, and study page, not just room overviews.
- Keep private repository findings in the notes vault, not in this repository,
  including drafts. Publication and deployment are separate approval steps.

## Performance evidence

- Capture a baseline before changing interactive studies, rendering, runtime
  boundaries, asset loading or geometry. Capture comparable runs after changes.
  Use `bun run perf:capture` and retain JSON records in `performance/runs/`.
- Use the owner's real Mac browser for desktop evidence. Record implementation,
  revision and dirty state, scenario, browser/device, viewport, DPR, reduced
  motion, sampling duration and development versus built mode.
- Keep the measured tab visible. Runs with visibility, viewport, route or study-setting
  changes, truncated samples or no frames are invalid comparisons.
- Repeat each scenario at least three times before claiming an improvement.
  Compare equivalent geometry, camera, playback, cutaway and explosion settings.
  Record camera framing separately until the harness can capture it.
- Track frame-interval p50/p95/p99, slow intervals, long tasks, long animation frames, document-load
  timings and observed resource sizes. Add simulation, Wasm bridge, CPU render
  submission, GPU execution and memory measurements when those seams are
  instrumented. Unsupported measurements remain unavailable, never zero.
- rAF cadence is not rendered FPS. CPU render submission is not GPU time.
  Resource timing sizes are not bundle sizes. A single document load is not a
  cold-load distribution. Do not claim Blood is faster without measured evidence.
- Keep collection explicit and local. Do not add per-frame remote telemetry,
  change production instrumentation or enable MCP dispatch for benchmarks.
