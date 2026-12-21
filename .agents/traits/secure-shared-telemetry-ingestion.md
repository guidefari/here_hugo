---
name: secure-shared-telemetry-ingestion
subject: Connecting applications to the owner's shared observability infrastructure
requirement: Reuse the selected local stack or authenticated hosted ingestion
  route instead of provisioning a stack per app. For hosted external senders,
  use authenticated OTLP/HTTP and the existing secret-management path. Keep
  shared ingestion credentials out of client bundles and native child
  environments. Infrastructure, exposure, and shared-token changes require
  separate approval.
applicability: Preserve deliberate project-specific targets such as GBFM's local
  Jaeger. This rule does not authorize credential retrieval or infrastructure
  changes.
purpose: Keep telemetry infrastructure reusable, secure, and separately owned
  from application instrumentation.
---
Sources: observability/targets/local/GUIDE.md, observability/targets/planetaryescape/GUIDE.md, and Foldkit Native docs/telemetry.md. hetzner-observability owns the hosted ingestion infrastructure.