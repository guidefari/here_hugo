---
name: verify-installed-effect-apis
subject: Selecting or changing Effect-specific APIs and integrations
requirement: Verify the project's installed Effect and integration versions and
  inspect their source before applying version-sensitive examples. Do not mix
  v3, prerelease, and stable v4 APIs or treat an older vendored snapshot as
  authoritative over the installed package.
purpose: Avoid plausible but unavailable APIs and incompatible integration assumptions.
---
Sources: ~/dotfiles/agents/.agents/skills/coding-standards/EFFECT.md and references/effect/GUIDE.md, Source Rule. backpine/effect-worker-mono likewise distinguishes installed Effect source from its older vendored snapshot.