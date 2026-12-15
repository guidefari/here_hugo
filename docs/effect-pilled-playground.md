# Effect pilled playground

Readers asked to run the walkthrough code without cloning a repo. Walkthrough
pages stay as they are. Each code step links out to a playground on
guidefari.com with a minimal snapshot of that step's code loaded.

## Playground telemetry

Production uses the existing Sentry browser client and its 10% trace sample.
Metrics are emitted independently of trace sampling. Development previews do not
initialize a second client or send telemetry.

| Signal | Meaning |
| --- | --- |
| `playground.operations` | Completed operations, grouped by bounded operation and outcome |
| `playground.duration` | Duration in milliseconds, useful for p50/p95 workspace, type startup, search, navigation and run latency |
| `playground.search.matches` | Search result count, including zero-result searches |
| `playground.workspace.files` | Number of project files when the workspace becomes usable |
| `playground.actions` | Search, result navigation, file tabs, folder controls and reset usage |

Run traces have child spans for boot, file synchronization, dependency install
and program execution. Failed installs and nonzero program exits are failures,
not application crashes. Superseded runs are cancelled, not failed. Platform
exceptions also use the existing sanitized Sentry error reporting.

Workspace readiness means the editor and workspace controls are mounted.
Type readiness is measured separately, including lazy editor loading and the
installed Effect declarations. A warm run's boot span measures access to the
cached runtime, not a fresh WebContainer boot.

Useful initial queries are failed-run rate by phase, p95 install/execute latency,
type unavailability rate, navigation failures, zero-result searches, and search
result clicks. Counts represent observed browser events, not unique people or
durable audit records. No identity, raw URL, snapshot ID, filename, source code,
search query, terminal output or saved edits is collected.

Only finite operation/action/outcome values and numeric measurements survive
the allowlist. The final metric envelope is filtered too, because the installed
Sentry SDK merges scope attributes after `beforeSendMetric`. Transport tests
verify parentage, cancellation, unsampled counts, and absence of synthetic
private data. Live Sentry ingestion still needs verification after an authorized
production build and deployment.

## Snapshots

A snapshot is the minimum code needed for one concept, runnable under Node.

```
apps/v2/src/components/code-walkthrough/snapshots/<day>/<slug>/
  package.json      name, description (the title, "Day N: ..."),
                    "type": "module", scripts.start = "tsx main.ts",
                    dependencies pinned (effect 4.2.0 when used, tsx)
  main.ts           entry point; prints what happens, then exits
  *.ts              any other files the concept needs, nothing more
  tsconfig.json     strict editor settings, no @types/node needed
```

- Relative imports use the `.ts` extension, so a snapshot also runs with
  plain `node main.ts` on Node 22.18+.

- Snapshot ids are `<day>/<slug>`, for example `day-03/04-worker-pool`.
- Snapshots are self-contained. Shared helpers are copied into each folder.
- No Bun APIs. Everything must run with `npx tsx main.ts` on Node.
- Simulated I/O uses timers, not network calls. Code that calls `fetch`
  keeps the call as the walkthrough shows it; `simulate.ts` replaces
  `globalThis.fetch` with a scripted fake server that honours `signal`.
- Each day has a `run-day-NN.test.ts` that runs its snapshots under Node
  via `run-snapshot.ts` and checks the output tells the step's story.

`snapshots/index.ts` exports the registry:

```ts
interface Snapshot {
  readonly id: string;            // "day-03/04-worker-pool"
  readonly title: string;         // package.json description
  readonly entry: string;         // "main.ts"
  readonly files: Readonly<Record<string, string>>; // path -> contents, includes package.json
}
export const snapshots: ReadonlyArray<Snapshot>;
export function findSnapshot(id: string): Snapshot | undefined;
```

The site serves each snapshot as static JSON at
`/play/snapshots/<day>/<slug>.json` with the `Snapshot` shape.

## Playground

`/play/?snapshot=<id>` loads that snapshot into a full-screen editor with no
site navigation: a `@pierre/trees` file tree (edited files marked `M`), a
`@pierre/diffs` editor (pierre-dark / pierre-light, following the site
theme) and a terminal backed by a WebContainer (Node in the browser). It
installs dependencies and runs `npm start`; Run or Cmd/Ctrl+Enter runs again.
Edits autosave per snapshot in localStorage. Without `?snapshot`, it lists
the available snapshots by day.

The **Clone** menu offers two ways to run one example locally:

- **Download ZIP** saves the project files as they appear in the editor, including
  unsaved changes. The browser creates the archive locally.
- **Copy Git command** checks out just the example's directory from the public
  repository and changes into it. This gets the latest published version, which
  can differ from a local preview. Examples missing from `origin/main` only offer
  the ZIP.

From the extracted folder or the directory the Git command opens, run
`bun install` and `bun run start`.

The walkthrough's "Run this" link adds `&from=<step>`, so the playground's
back link returns to that step of the post (`origin.ts` maps each day to its
post).

WebContainers need cross-origin isolation. Only `/play/` responses get
`Cross-Origin-Opener-Policy: same-origin` and
`Cross-Origin-Embedder-Policy: require-corp`; the rest of the site is
untouched.

## Walkthrough link

A code step may name a snapshot. Its code pane then shows a
"Run this ↗" link to `/play/?snapshot=<id>`, opening in a new tab.

## WebContainer licensing

The `@webcontainer/api` npm package is MIT licensed, but it boots a hosted
runtime from StackBlitz, and using that runtime has its own terms. The
commercial usage page (https://webcontainers.io/enterprise) says: "Licensing
is required for production usage of the API in a commercial, for-profit
setting", and "Prototypes or POCs do not require a commercial license." It
does not spell out terms for personal or non-commercial sites.

This playground is a free page on a personal blog: no paid product, no
customers, no employees served through it. That reads as outside the
"commercial, for-profit" condition, but the page is not an explicit grant. If
the blog ever sells something through the playground, or if StackBlitz
changes those terms, check again or ask StackBlitz sales.
