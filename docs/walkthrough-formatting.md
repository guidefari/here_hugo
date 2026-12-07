# Walkthrough code formatting

Run `bun run --cwd apps/v2 format:walkthrough` after editing walkthrough code.
Run `bun run --cwd apps/v2 check:walkthrough-format` to check without writing.
The deployment workflow runs this check through `check:walkthrough`.

Runnable snapshots and demo source files share an 80-column Oxfmt rule in
`.oxfmtrc.json`. The globs cover every day, including future snapshots.
Format the source files, not a separate copy made only for presentation.

Every presentation snippet also passes through Oxfmt at compile time,
including older lessons assembled from strings. Formatting happens before
compiler hovers and syntax highlighting.

The formatting stage maps source characters to their formatted lines and
updates focus, prose references and execution-history targets together.
Compilation fails if it cannot safely map a snippet. Tests cover every
lesson, stable line identities and formatting idempotence.

For new lessons, still prefer formatted runnable source imported with `?raw`,
as Day 3 does. This keeps the presentation, playground and executed program
aligned without maintaining a second copy.
