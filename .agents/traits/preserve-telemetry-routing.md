---
name: preserve-telemetry-routing
subject: Selecting telemetry destinations and enabled signals for an application runtime
requirement: Inspect and preserve the existing destination, protocol, per-signal
  configuration, and opt-outs. Choose a target explicitly when the project has
  not selected one; do not silently redirect production telemetry, enable
  disabled signals, or duplicate export. Keep intentionally distinct platform
  and application telemetry paths separate.
purpose: Respect operational ownership and avoid surprising cost, privacy, or
  delivery changes.
---
Sources: ~/dotfiles/agents/.agents/skills/observability/SKILL.md and coding-standards/OBSERVABILITY.md. GBFM deliberately uses different native, Sentry, and local telemetry paths.