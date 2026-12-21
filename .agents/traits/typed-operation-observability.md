---
name: typed-operation-observability
subject: Outcome instrumentation of Effect application operations
requirement: Record structured operation outcomes and duration at the owning
  boundary, distinguishing success, expected refusal or conflict, cancellation,
  dependency failure, and defects where relevant. Do not treat every non-success
  as an incident or turn best-effort diagnostics into the authoritative audit or
  recovery record.
applicability: Apply when adding or changing instrumentation; do not require
  every helper to emit every signal.
purpose: Make useful work and recovery needs visible without misleading failure
  counts or noisy incident reporting.
---
Sources: coding-standards/OBSERVABILITY.md; Finances packages/telemetry/src/operations.ts; Moor apps/cli/src/services/telemetry.ts.