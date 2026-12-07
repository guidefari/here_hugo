# Walkthrough code formatting

Run `bun run --cwd apps/v2 format:walkthrough` after editing walkthrough code.
Run `bun run --cwd apps/v2 check:walkthrough-format` to check without writing.
The deployment workflow runs this check through `check:walkthrough`.

Runnable snapshots and demo source files share an 80-column Oxfmt rule in
`.oxfmtrc.json`. The globs cover every day, including future snapshots.
Format the source files, not a separate copy made only for presentation.

For new lessons, import formatted runnable source with `?raw`, as Day 3 does.
That keeps the presentation, playground and executed program aligned.
Do not format code after assigning line IDs: focus, hover references and
execution histories depend on those IDs.

Older lessons contain snippets assembled from strings. Oxfmt formats their
surrounding TypeScript but not the code inside those strings. They are not
automatically reformatted by this check; move them to file-backed sources
when revising those lessons, preserving their line references.
