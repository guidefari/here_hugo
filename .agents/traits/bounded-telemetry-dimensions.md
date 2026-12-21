---
name: bounded-telemetry-dimensions
subject: Metric dimensions and indexed log labels
requirement: Use bounded dimensions such as operation, dependency, environment,
  and finite outcome. Do not use request, trace, user, tenant, job, or
  operation-instance identifiers, raw URLs, SQL, or arbitrary exception messages
  as metric or indexed-log labels. Approved correlation identifiers may appear
  in structured log fields or span attributes.
purpose: Avoid cardinality explosions and unnecessary indexing of sensitive identifiers.
---
Source: ~/dotfiles/agents/.agents/skills/coding-standards/OBSERVABILITY.md, Metric and label design.