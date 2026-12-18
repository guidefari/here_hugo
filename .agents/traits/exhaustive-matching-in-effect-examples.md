---
name: exhaustive-matching-in-effect-examples
subject: Discriminated union handling in the Effect-pilled walkthroughs and
  their runnable Effect examples.
requirement: Use exhaustive Effect pattern matching when branching on the
  variants of a discriminated union. Adding a variant must cause a type error
  until its handler is provided.
applicability: Applies to Effect code on slides, in demos and in downloadable
  snapshots. Plain TypeScript alternatives and simple boolean guards such as if
  (!response.ok) are exempt.
purpose: Teach idiomatic Effect and prevent new events or outcomes from silently
  falling through an existing branch.
---
Use Match.tagsExhaustive for _tag, Match.discriminatorsExhaustive for fields such as type or status, or a dedicated matcher such as Exit.match. See docs/walkthrough-writing.md.