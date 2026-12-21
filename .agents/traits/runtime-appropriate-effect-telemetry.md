---
name: runtime-appropriate-effect-telemetry
subject: Telemetry integration selection in Effect application runtimes
requirement: Prefer Effect-native OTLP layers for Effect-owned CLI and server
  diagnostics when they fit the runtime. Preserve established Sentry
  integrations for web, mobile, and other application surfaces; bridge Effect
  spans into the existing runtime tracer instead of registering a second
  competing provider.
applicability: Follow installed integration APIs and the existing runtime
  contract. Sentry may own errors, traces, metrics, or logs; do not assume it is
  errors-only or force a backend migration.
purpose: Reuse appropriate instrumentation ownership rather than imposing one
  SDK or backend across unlike runtimes.
---
Examples: Oracle src/telemetry/live.ts, GBFM apps/server/src/runtime/sentry-worker.ts, Abstract Rhythm packages/functions/src/telemetry.ts, and Moor apps/cli/src/services/sentry.ts.