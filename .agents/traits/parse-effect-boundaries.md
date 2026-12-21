---
name: parse-effect-boundaries
subject: External, serialized, persisted, or framework-shaped input entering
  Effect application logic
requirement: Parse input with Effect Schema at the boundary and pass the decoded
  or refined value inward. Do not validate and continue using the original
  unrefined value, or use type assertions to bypass decoding. Keep expected
  parsing failures in the typed error channel.
applicability: Applies where Effect Schema is established. Synchronous throwing
  decoders are acceptable in deliberate script, test, or startup boundaries; do
  not require Effect adoption elsewhere.
purpose: Prevent untrusted runtime data from masquerading as validated domain values.
---
Sources: ~/dotfiles/agents/.agents/skills/coding-standards/EFFECT.md, Schema and parsing; references/effect/references/SCHEMA.md, Construction Versus Decoding. Examples: Fitness apps/api/src/store.ts and OpenCode Review src/platform/git-change-source.ts.