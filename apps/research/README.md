# Research

An Effect UI reading app at `research.guidefari.com`, managed by the root
Alchemy stack. It shares the main blog's palette, not its content or navigation.

```sh
bun run dev:research
bun run build:research
```

Development runs at `http://localhost:1415`.

`bun run verify` checks the content compiler, Effect UI scenes and runtime routing,
GPU experiments, types, and production
build. The build compiles the approved Markdown into a browser content bundle and
generates RSS. The Markdown compiler retains heading anchors, citations, Shiki
highlighting, and embedded HTML figures without an Astro application runtime.

The Effect UI model owns the current URL and library filter. Direct report links,
browser back/forward, and contents anchors work through its browser router.
Major headings become short chapters with previous/next links. The reading map
stays beside the text on wide screens and collapses into a sticky button on
narrow screens. Existing subsection links select their containing chapter.
Printing includes the complete report, not just the selected chapter.
Cloudflare serves the app shell for deep links. There is no backend or database.
Only committed, reviewed Markdown enters the trusted HTML rendering boundary.

The GPU lab lives at `/gpu/`, with its scene links under `/gpu/scenes/`.
Its source and assets are included in the Research build. There is no GPU proxy,
service binding, or second development server. The shared entry lazy-loads
Research's Effect UI runtime or the experiments' existing Foldkit runtime for the
requested path. Crossing that boundary performs a full document navigation, so
styles and rendering lifecycles remain separate.

Effect UI, DevTools and UI Kit use the same pinned snapshot. Development starts
a read-only Effect UI inspector on loopback port 43990. Dispatch, WebMCP and
hot-state preservation are disabled; the inspector is excluded from production.

`bun run --cwd apps/research lint:gpu` retains the experiments' existing lint
rules. `bun run verify:research-hosting` checks the deployed document routes
without following redirects and confirms they share one app entry. Deployment
runs that check after publishing.

## Add a report

Copy `templates/report.md` into `src/content/reports/` with a descriptive filename.
Reports are non-draft by default, including when the field is omitted. Use
`draft: true` only when the user explicitly requests a draft. Explicit drafts have
no generated page and are excluded from the library and RSS, including in
development. Deployment remains a separate approval step.

Each report needs a title, description, and research date. Optional fields are
`updated` and `tags`. Use headings starting at `##`: the page supplies the title
and generates a table of contents from second-level headings.

Supporting source notes can set `parent` to the main report's ID. They have their
own reading pages and a link back to the report. They appear in the homepage
library with their parent identified, but not as separate RSS entries. The main
report also lists them under "Supporting research".

The homepage lists every published report and source note, plus every experiment
and study page. Room tiles link to the overviews; the page directory links to GPU
scenes, foundations modules, breadth areas, project routes, wheel studies, and
standalone studies such as the E46 board. Catalogue-backed links follow their
source data. Add new standalone pages to `src/home/pages.ts`.

Keep citations, evidence cutoffs, limitations, and AI attribution intact. Convert
Obsidian wikilinks to ordinary Markdown links and include only approved public
attachments. The site never reads `~/notes` directly. Do not copy private or
employer material into this repository, even as a draft.

## Imported collections

- Cloudflare/npm: two main reports, 19 source notes, and four source guides.
  Evidence cutoff: 8 November 2026. Earlier working outlines remain in the vault.
- Docker on macOS: the preserved agent-written explainer and interactive diagrams.
- Effect services and layers: the preserved agent-written explainer.

These were copied from the approved research collections in the notes vault.
Original notes were left unchanged. Vault links were converted to site links;
links to the main blog use its full domain. Importing does not reverify claims.
The SOPS explainer is also included, with a visual of the decryption boundary
and call trees for local and Flux deployments. Its local deployment appendix stays
in the notes vault, not in this repository.

## Visual explanations

The repository's `research` skill references `show-me`. Load both when authoring
reports and choose a small diagram, call tree, comparison, or HTML figure that
makes the central mechanism clear. See `AGENTS.md` for the authoring workflow.

The production domain is declared on the `Research` Worker in `alchemy.run.ts`.
Review the Alchemy plan before deploying. The root stack also owns the main blog,
media, and Discord crossposting, so a whole-stack deploy may update them.

## Wheel atlas media

The wheel atlas uses the existing Alchemy-managed R2 bucket
`here-hugo-prod-media`, served at `https://media.guidefari.com`. Image binaries
are not stored in Git. `src/wheels/assets.json` records each immutable URL,
SHA-256 fingerprint, byte length and content type. Source credits, licences and
identification limits remain in the catalogue and its Sources panel.

Keep local upload inputs under the ignored `public/wheels/` directory. With
Cloudflare credentials supplied securely in the environment, run from the
repository root:

```sh
bun run scripts/upload-wheel-media.ts
```

The uploader uses `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (or
`CLOUDFLARE_DEFAULT_ACCOUNT_ID`). If no account is configured, discovery must
return exactly one account. It never replaces different bytes at an existing
key. Each successful upload is downloaded and checked before the manifest is
saved. Objects carry a one-year immutable cache policy.

The Deploy workflow supports `plan_only: true` for reviewing the production
plan with the existing CI secrets before dispatching a deployment.
