---
name: lifecycle-safe-effect-telemetry
subject: Telemetry exporter construction and shutdown in Effect applications
requirement: Own exporters in runtime composition rather than constructing them
  in domain operations or per call. Flush and finalize within the host lifecycle
  and deadline. Bound exporter failures and retries, keep telemetry failure
  separate from business failure, and preserve the original business outcome.
applicability: Use the project's established telemetry integration and supported
  host hooks; this does not select a backend or authorize infrastructure
  changes.
purpose: Deliver telemetry without leaking resources, overrunning short-lived
  hosts, or changing application behavior.
---
Source: ~/dotfiles/agents/.agents/skills/coding-standards/EFFECT_OBSERVABILITY.md, Runtime Layer and exporter ownership.