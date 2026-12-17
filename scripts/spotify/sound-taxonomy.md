# Evidence based sound taxonomy

Research report: `~/reports/Listening room sound taxonomy.md`. Its notes are in
`~/research_notes/Listening room sound taxonomy/`.

## Implemented foundation

`apps/spotify/src/music-taxonomy.ts` provides a versioned, multi-label vocabulary,
same-facet parent relationships, evidence-scoped suggestions, owner replace,
adjust and suppress operations, and release-specific label credits.

Sounds, scenes, moods, activities and playlist purposes remain distinct. There is
no generic global-music bucket or rule that infers genre from a label, location or
artist. A confirmed track occurrence does not become a whole-playlist verdict.
Candidates remain candidates, and owner corrections win over fresh suggestions.

`packages/spotify-api/evidence-sampling.ts` selects deterministic positions across
equal population bands, rather than taking only a playlist's opening tracks.
Small selections retain all available positions. This does not infer prevalence
from six tracks, repair missing positions or claim completeness of a cached source.

The initial vocabulary is a reviewed proposal, not an automatic reclassification.
In particular, IDM and braindance overlap without being identical; drone is not
always ambient; dub techno is distinct from dub reggae; microfunk is not liquid
DnB; Afrobeat and Afrobeats remain separate. Research purpose does not imply focus
activity, and scene membership does not infer a nationality-based sound.

## Enrichment preview

`scripts/spotify/enrich-playlists.ts` builds per-playlist evidence and a local
sound snapshot. It does not publish KV data or deploy the Worker.

```sh
bun scripts/spotify/enrich-playlists.ts --pending-only --cached-evidence --wikidata-first --providers-cached
bun scripts/spotify/enrich-recordings.ts
bun scripts/spotify/merge-enrichment.ts
bun scripts/spotify/merge-enrichment.ts --write-local
```

The first command is offline and writes an ignored preview using cached provider
responses. The recording recovery command uses direct MusicBrainz ISRC lookups,
then artist, recording and matching release-group metadata. It saves progress
after each playlist and resumes successful recoveries. Indexed search is not
required. Both provider clients retain bounded retries.

The merger preserves previously supported entries, fills gaps from successful
provider candidates, and applies reviewed public sources only to matching
subjects. Its default output is `.cache/music-enrichment/combined.json`.
`--write-local` promotes the combined server-only snapshot only when every
nonempty source playlist has a sound. It never publishes KV data.

Omit `--providers-cached` from the first command to resolve identifiers through
Wikidata. Omit `--wikidata-first` to also fetch MusicBrainz genres by resolved ID.
Without `--cached-evidence`, missing playlist evidence is collected from public
Spotify playlist items through OpenSound, using the existing production grant.
Cloudflare credentials are needed only for that live collection.

Provider requests are serial, separated by at least 1.25 seconds, with four
bounded attempts and a capped retry delay. Only successful responses are cached.
Transient failure does not become an empty genre result. Cached identifier facts
can be reused across changed batch boundaries.

All 525 source IDs receive an entry, including hidden entries. Enrichment does not
change visibility. `provider-retry`, `needs-evidence` and `empty` remain distinct,
with a concrete next action. Raw samples and provider responses stay ignored.
Live spread samples and opening-only cached samples have different provenance.
Neither establishes whole-playlist prevalence.

The completed capture contains 522 tagged nonempty source playlists and three
explicitly empty playlists. The published shelf contains 517 nonempty playlists
and those same three empty playlists; five hidden entries stay hidden. Coverage
means at least one supported sound association, not comprehensive track analysis
or guaranteed fine-subgenre coverage. Taxonomy version 3 adds supported regional
and production styles, including Xigaza, TrapSu, Afro house and broken beat.

Reviewed facts live in `apps/spotify/src/playlist-sound-reviews.json`. Reviews
shared across playlists require a matching stable Spotify artist ID and name.
Recording reviews require the exact title and credited artist. Curator reviews
require the declared phrase in the selected playlist title. Every external fact
retains its public HTTPS source and review rationale.

Wikidata identity links and genre claims use CC0 attribution. MusicBrainz core
identities and supplementary genre associations have separate licensing; exports
using its genres retain CC BY-NC-SA attribution. Exact Spotify identifier links
are preferred. Name-only resolution must yield one candidate entity; ambiguous
matches abstain. Provider genres are mapped into the versioned sound vocabulary,
not arbitrary non-musical tags.

Artist and release associations have `contains` scope, while explicit genre
words in curator titles have `playlist` scope. Associations are not audio
analysis or owner corrections. Curator declarations sort first. Release-specific
label credits and persisted owner tag editing remain unfinished.

Local owner APIs apply the checked snapshot, preserving existing scalar genres
and mood fields. The Worker can read an optional `catalogue:enrichment` KV overlay.
An overlay applies only to its matching catalogue capture. Cursors bind to the
enrichment revision; hidden entries are removed before filtering or counts.
Publishing the shelf preserves attribution. Do not deploy or publish a changed
classification snapshot without approval.

## Publish from Linux

The Mac is not needed to publish an approved enrichment snapshot:

```sh
bun scripts/spotify/publish-enrichment.ts
bun scripts/spotify/publish-enrichment.ts --publish
```

The first command prepares a preview against the currently published Cloudflare
catalogue. The second backs up the existing overlay and writes only
`catalogue:enrichment`. Both require the existing Cloudflare environment
credentials. Neither reads the OAuth grant or changes `catalogue:public`,
visibility drafts, private archives or Spotify permissions.

Publication requires a matching catalogue capture and complete enrichment for
its public IDs. Entries absent from the published shelf are excluded. A second
read detects concurrent visibility changes before the write. A failed write
requires inspecting KV before retrying. The Worker and frontend are deployed
separately through `infra/spotify.run.ts`.

## AI execution boundary

As checked on 2026-12-16, Spotify Developer Terms dated December 8 explicitly
include metadata and playlists in Spotify Content and restrict AI ingestion in
IV.2.1.1 and IV.4.1:
https://developer.spotify.com/terms

The separately served Developer Policy is future-effective January 7, 2027:
https://developer.spotify.com/policy

No new Spotify-derived classifier run or raw catalogue upload to an AI service
is enabled by these modules. Independent metadata enrichment does not use Jev.
The newly approved $2 Jev budget is unspent. Budget approval alone does not decide
provider permissions. Existing archives, visibility files and public tags are
not deleted or changed as a purported compliance remedy.

## Next integration

Refresh evidence when playlist contents change and review associations, especially
where a broad artist association could be refined to a recording-specific style.
Labels need release-edition matches, not artist-wide assumptions. Independently
licensed facts and proprietary supplementary tags need separate provenance.

Wire facet-specific owner overrides into the existing local editor only after
testing persistence and revision conflicts. Public projection must exclude hidden
entries and private evidence, preserve existing scalar API fields deliberately,
and publish arrays plus parent-aware filters together. No new hosted service,
database migration or deployment is required for the foundation in this change.

Acceptance requires both coverage and accuracy: account for all approved IDs and
every previously untagged entry, measure sound and fine-subgenre coverage
separately from purpose-only coverage, and retain specific recovery actions rather
than a permanent blank badge. Do not fill uncertainty with invented genres.
