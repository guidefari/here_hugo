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

## Current execution boundary

As checked on 2026-12-16, Spotify Developer Terms dated December 8 explicitly
include metadata and playlists in Spotify Content and restrict AI ingestion in
IV.2.1.1 and IV.4.1:
https://developer.spotify.com/terms

The separately served Developer Policy is future-effective January 7, 2027:
https://developer.spotify.com/policy

No new Spotify-derived classifier run, bulk enrichment or raw catalogue upload
to an AI service is enabled by these modules. Tests use synthetic records only.
The newly approved $2 Jev budget is unspent. Budget approval alone does not decide
provider permissions. Existing archives, visibility files and public tags are
not deleted or changed as a purported compliance remedy.

## Next integration

Resolve source-use permissions before real-data enrichment or reclassification.
Then retain structured recording/release identities and source provenance,
recover missing cache positions, and keep a per-playlist review ledger.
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
