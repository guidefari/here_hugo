---
name: verify-telemetry-delivery-per-signal
subject: Verification claims for telemetry instrumentation and export
requirement: Test emitted records through supported real service seams,
  including privacy and relevant outcome paths. Before claiming delivery,
  retrieve a known producer record from each enabled signal's actual backend and
  verify service, environment, timestamps, and correlation. Distinguish
  configured code, deployed code, accepted ingestion, and retained queryable
  data; report unverified stages explicitly.
applicability: Source-only reviews do not require starting services or sending
  telemetry; they must not claim live delivery.
purpose: Prevent a connected SDK, successful OTLP response, or running collector
  from being mistaken for working observability.
---
Sources: coding-standards/OBSERVABILITY.md, Verification and completion; observability/SKILL.md; EPUB docs/engine-observability.md.