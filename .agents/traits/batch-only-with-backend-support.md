---
name: batch-only-with-backend-support
subject: RequestResolver batching of backend calls in Effect applications
requirement: Use RequestResolver batching only when the backend can satisfy
  multiple keys through a genuine batch operation. For per-item-only endpoints,
  use explicitly bounded concurrency and, when useful, a cache rather than a
  resolver that still performs one backend call per item.
purpose: Make batching reduce actual backend work instead of adding
  orchestration without reducing calls.
---
Source: ~/dotfiles/agents/.agents/skills/coding-standards/references/effect/references/CACHING.md, Request Batching.