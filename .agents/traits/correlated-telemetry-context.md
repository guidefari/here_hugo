---
name: correlated-telemetry-context
subject: Trace propagation and diagnostic correlation across application boundaries
requirement: Use stable service, environment, release, and operation identity.
  Preserve inbound trace parentage and propagate supported standard context
  across runtime or transport boundaries. Keep span names stable, use reviewed
  fields for correlation, and do not equate a shared custom request ID with
  correct trace parentage.
applicability: Validate untrusted context and never treat tracing fields or
  baggage as authorization. Distinct durable-work lifetimes may use trace links
  rather than a permanently open request span.
purpose: Make related work diagnosable across services and releases without
  inventing disconnected traces or unsafe correlation fields.
---
Sources: coding-standards/OBSERVABILITY.md, Correlation and span boundaries; GBFM docs/observability.md; SRX tools/cli-telemetry/src/Telemetry.ts.