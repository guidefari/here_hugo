---
name: effect-construction-and-composition
subject: Dependency construction and runtime wiring in Effect applications
requirement: Use Effect services and Layers for dependency-bearing
  responsibilities. Capture implementation dependencies during construction, and
  select and compose live implementations at application entrypoints or
  composition roots. Ordinary domain operations must not construct production
  layers or read raw environment configuration. Use Config at
  runtime-configuration boundaries rather than ambient environment access in
  application logic.
applicability: Preserve established compatible service-tag styles and
  intentional adapters to non-Effect frameworks. Does not prescribe whether a
  service and its implementation occupy one file or separate app-specific
  adapter modules.
purpose: Keep domain behavior independent of runtime wiring and make
  dependencies explicit and substitutable.
---
Sources: ~/dotfiles/agents/.agents/skills/coding-standards/EFFECT.md, Services and Layers; references/effect/GUIDE.md, Runtime configuration. Layout varies intentionally between Moor and OpenCode Review.