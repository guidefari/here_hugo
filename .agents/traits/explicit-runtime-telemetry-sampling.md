---
name: explicit-runtime-telemetry-sampling
subject: Sampling and optional telemetry collection in an application runtime
requirement: Choose and document sampling and collection policies for the
  runtime and operational questions, preserving inherited trace decisions where
  supported. Do not impose one universal sampling rate or enable replay,
  profiling, screenshots, view hierarchy, or additional logs merely because the
  SDK supports them. Review volume, cost, and privacy before expanding
  collection.
purpose: Preserve useful correlated evidence without unnecessary collection or
  unbounded telemetry cost.
---
Examples: GBFM has parent-aware route sampling and approved connected-client sampling; Fitness and Here Hugo use different policies; Finances mobile disables traces and profiling. Source: coding-standards/OBSERVABILITY.md, Export, sampling, and lifecycle.