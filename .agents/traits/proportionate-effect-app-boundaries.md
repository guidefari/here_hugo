---
name: proportionate-effect-app-boundaries
subject: New or explicitly requested Effect and Bun application/package structure
requirement: "Use backpine/effect-worker-mono as the preferred ownership
  reference: executable surfaces and runtime composition in apps, shared schemas
  and typed errors in domain packages, and reusable policy and capability
  contracts separate from live platform adapters. Dependencies point inward;
  shared packages must not import apps. Use declared workspace exports rather
  than relative imports into another workspace's source. Add only packages and
  surfaces required now, and document the adopted project-specific map and
  dependency direction."
applicability: An ownership and layout reference, not a mandatory full stack or
  automatic restructuring rule. Preserve compatible established feature-oriented
  layouts; existing apps need no migration merely to match this reference.
purpose: Keep reusable behavior platform-independent and make the architecture
  understandable without unnecessary packages.
---
Source: ~/dotfiles/agents/.agents/skills/coding-standards/references/effect-worker-mono/GUIDE.md. Example: ~/source/oss/moor/docs/architecture.md. Duff and OpenCode Review demonstrate compatible feature-oriented boundaries.