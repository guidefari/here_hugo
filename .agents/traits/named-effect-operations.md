---
name: named-effect-operations
subject: Public service methods and non-trivial internal service or adapter
  operations in Effect application code
requirement: Define operations with named Effect.fn("Domain.operation")
  boundaries. Use Effect.gen for workflow composition and reserve
  Effect.fnUntraced for internal helpers whose tracing metadata is deliberately
  unnecessary.
applicability: Use the project's installed Effect APIs and preserve established
  compatible conventions; do not require Effect adoption in unrelated non-Effect
  code.
purpose: Make meaningful operations identifiable in traces and failures without
  obscuring their workflows.
---
Explicit preference: ~/dotfiles/agents/.agents/skills/coding-standards/references/effect/GUIDE.md:38-40. Project guidance: ~/source/oss/duff/AGENTS.md. Examples: ~/source/oss/opencode-review/src/platform/git-change-source.ts:53 and ~/source/oss/fitness/apps/api/src/store.ts:29.