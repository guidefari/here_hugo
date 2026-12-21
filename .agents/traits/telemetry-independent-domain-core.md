---
name: telemetry-independent-domain-core
subject: Pure domain decisions in applications with observability
requirement: Keep pure domain functions independent of loggers, spans, metrics,
  exporters, and telemetry runtimes. Observe returned decisions from the owning
  service or adapter; a domain module may expose a pure safe-field projection
  without performing export or logging.
purpose: Preserve deterministic business logic and keep diagnostic plumbing at
  its actual ownership boundary.
---
Source: ~/dotfiles/agents/.agents/skills/coding-standards/OBSERVABILITY.md, Keep the core independent.