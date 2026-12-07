# Effect type-aware checks

Run `bun run lint:effect` to check the runnable walkthrough sources and all
playground snapshots with Effect's recommended type-aware Oxlint rules.
`check:walkthrough` runs this in CI alongside normal typechecking, formatting
and execution tests.

The repository pins `@effect/tsgo` for its TypeScript 7, TSRS and Oxlint versions.
The `effect-tsgo oxlint` wrapper supplies the patched tools without modifying
the installed compiler or globally changing other projects.

`bun run check:effect-lint` proves the integration works: a temporary project
with a floating Effect must fail with the Effect-specific diagnostic, and a
valid program must pass. Configuration alone is not the proof.

The recommended preset reports warnings as well as errors. Warnings remain
visible, including findings in older teaching examples. Errors fail the check.
This is a source-authoring and CI check for the exact files shipped to the
playground, not live linting of browser edits.

Lint catches unsafe or redundant patterns. It cannot decide whether a helper
is useful to a beginner or whether a scenario is explained clearly. Keep that
manual review separate.
