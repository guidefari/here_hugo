---
name: precise-effect-schema-optionality
subject: Optional and nullable fields in Effect schemas
requirement: Distinguish absent keys, explicit undefined, and null in the
  contract. Use optionalKey for absent JSON or storage keys and optional only
  when explicit undefined is valid. Keep normalized defaulted domain values
  required rather than weakening their types for construction convenience.
applicability: Use the equivalent APIs available in the project's installed Effect version.
purpose: Preserve the actual wire and domain invariants rather than conflating
  different forms of absence.
---
Source: ~/dotfiles/agents/.agents/skills/coding-standards/references/effect/references/SCHEMA.md, Optionality And Defaults.