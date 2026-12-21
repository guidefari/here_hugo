---
name: redacted-effect-secrets
subject: Secrets and secret-bearing diagnostics in Effect applications
requirement: Represent secrets with Redacted and unwrap them only inside the
  adapter that requires the raw value. Keep credentials out of errors, logs,
  traces, metrics, and exported provider causes; Redacted does not sanitize
  copies embedded in strings or external errors.
purpose: Prevent accidental credential disclosure through application and
  observability boundaries.
---
Sources: ~/dotfiles/agents/.agents/skills/coding-standards/EFFECT.md, Redacted values; EFFECT_OBSERVABILITY.md, Typed failures and safe export.