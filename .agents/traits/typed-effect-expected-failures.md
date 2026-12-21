---
name: typed-effect-expected-failures
subject: Recoverable domain, authorization, parsing, provider, persistence, and
  workflow failures in Effect-based responsibilities
requirement: Represent expected failures in precise typed Effect error channels
  using the repository's established tagged-error mechanism. Do not turn
  ordinary failures into unchecked defects, hidden promise rejections, or empty
  successful results. Catch or retry only where the boundary has a truthful
  recovery policy, and leave exhausted failures visible.
applicability: Defects remain appropriate for genuine programmer invariants;
  translate typed errors deliberately at non-Effect public boundaries. Do not
  require Effect adoption in unrelated code.
purpose: Let callers distinguish and handle meaningful failure outcomes without
  losing operational evidence.
---
Sources: ~/dotfiles/agents/.agents/skills/coding-standards/EFFECT.md, Typed errors; references/effect/GUIDE.md, Boundary Rules. Duff AGENTS.md explicitly forbids turning failed comparisons into empty successful reviews.