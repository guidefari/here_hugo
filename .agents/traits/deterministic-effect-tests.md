---
name: deterministic-effect-tests
subject: Tests for Effect-owned behavior, time, concurrency, and scoped services
requirement: Prefer Effect-aware tests and explicit service layers. Use
  TestClock for simulated time and Deferred, Queue, Latch, Ref, or explicit
  synchronization hooks for concurrent coordination instead of arbitrary sleeps.
  Use live runtime tests only when live behavior is what the test verifies.
  Derive valid generated domain data from Effect schemas where practical, and
  make property predicates fail through assertions or failing effects rather
  than merely returning false.
applicability: Follow the project's installed Effect testing APIs and
  established runner; do not impose @effect/vitest on a Bun integration-test
  suite. Exercise observable behavior through intentional service or adapter
  seams, not module mocks or method spies.
purpose: Make asynchronous behavior reproducible while testing the contracts
  callers actually use.
---
Sources: ~/dotfiles/agents/.agents/skills/coding-standards/EFFECT.md, Testing and Schema-derived generation. Examples: Moor apps/cli/test/login.test.ts and Duff packages/core/src/dashboard/DashboardData.test.ts.