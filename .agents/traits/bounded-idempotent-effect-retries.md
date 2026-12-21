---
name: bounded-idempotent-effect-retries
subject: Retries of failing operations in Effect applications
requirement: Retry only proven-idempotent operations at the narrowest boundary,
  using bounded Effect retry schedules. Leave exhausted failures visible unless
  that boundary has a truthful fallback; do not replace retry policy with manual
  sleep loops.
purpose: Avoid duplicate side effects, runaway retries, and hidden operational failures.
---
Source: ~/dotfiles/agents/.agents/skills/coding-standards/references/effect/references/SCHEDULING.md. Reference example: backpine/effect-worker-mono at 71cd2a70d3695f479c7c5d851f45fc22b2d76fa4, apps/cli/src/services/api.ts retries reads and bounds the command deadline.