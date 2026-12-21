---
name: single-owner-effect-observability
subject: Operation spans and failure reporting in Effect workflows
requirement: Record meaningful operations and failures once at their owning
  boundary. Do not wrap a named Effect.fn operation in an identical withSpan or
  log the same failure at every layer. Place retry instrumentation deliberately
  so per-attempt signals are distinct from final logical outcomes.
purpose: Keep telemetry understandable and avoid duplicate spans, errors, and
  misleading outcome counts.
---
Source: ~/dotfiles/agents/.agents/skills/coding-standards/EFFECT_OBSERVABILITY.md, Operation spans and Typed failures and safe export.