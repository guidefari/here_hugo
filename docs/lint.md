# Linting

Run `bun run lint` from the repository root. It uses the maintained
`@cloudflare/oxlint-config` preset and the matching Oxlint/tsrs toolchain,
then runs Research's existing GPU rules. The vendored GPU anti-slop rules
and Foldkit checks remain intact.

`bun run lint:audit` shows every finding, including existing debt.
`lint-baseline.json` records the pre-adoption count for each file and rule.
The normal check fails when any count increases or a new file has findings.
New walkthrough files have no baseline allowances. Fix existing findings
incrementally and reduce their baseline counts; do not regenerate the
baseline just to admit new code.

Generated output, installed agent skills, and vendored lint implementation
files are excluded. Application source remains checked. Astro's TypeScript
configuration supplies its generated types to the type-aware linter. The lint
command runs Astro sync and Research content compilation first, so a clean
checkout also has the generated modules imported by application code and tests.

The preset's permissive test overrides do not relax our bans on `any`,
non-null assertions, or unsafe argument/member access in TypeScript tests.
The compiler and behavior tests remain separate checks.

Workspace typechecks use the pinned `tsrs`, with the same tsconfig options.
Walkthrough snapshots run sequentially to bound aggregate memory. Their
tsconfigs have no Effect plugin; the separate Effect lint checks remain required.
General and GPU type-aware lint already use Rust through the installed tsrs.
Staged commit checks deliberately remain syntax-only, without builds or types.
