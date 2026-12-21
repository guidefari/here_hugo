---
name: effect-scoped-resource-ownership
subject: Effect layers and operations that acquire resources or start background work
requirement: The acquiring layer or explicit operation scope must own cleanup.
  Use scoped acquisition/finalization for cleanup-requiring resources and scoped
  fibers or equivalent managed fiber containers for background work. Layer
  acquisition must complete instead of running a forever loop inline; resource
  lifetimes must not escape their intended owner.
applicability: Applies to resources and background work owned by Effect,
  including listeners, streams, subscriptions, processes, and handles. Preserve
  deliberate explicit cleanup at non-Effect consumer APIs.
purpose: Prevent leaked resources, orphaned work, and application startup
  blocked by long-lived loops.
---
Sources: ~/dotfiles/agents/.agents/skills/coding-standards/EFFECT.md, Resource lifecycle; references/effect/references/SERVICES_LAYERS.md, Long-Lived Work. Example: ~/dotfiles/agents/.agents/skills/secure-input/scripts/macos.ts:18-31.