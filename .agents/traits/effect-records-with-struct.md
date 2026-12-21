---
name: effect-records-with-struct
subject: New ordinary data records and scalar domain identifiers in Effect
  Schema applications
requirement: Default ordinary records to Schema.Struct with a same-name
  interface and scalar identifiers to constrained branded schemas. Do not
  introduce Schema.Class or Schema.TaggedClass as the default data-modeling
  style. Tagged-error classes remain appropriate for typed failures.
applicability: Follow installed Effect APIs and preserve established compatible
  representations. Do not migrate existing data models solely to satisfy this
  default.
purpose: Keep runtime schemas and TypeScript data shapes aligned without
  unnecessary class-based modeling.
---
Source: ~/dotfiles/agents/.agents/skills/coding-standards/references/effect/references/SCHEMA.md. Examples: OpenSound packages/apple-effect/src/catalog.ts:17-32 and Duff packages/core/src/dashboard/DashboardData.ts.