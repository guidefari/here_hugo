# Public playlist catalogue

The public shelf is a checked-in projection, not a live view of private databases.
Spotify is authoritative for playlist metadata; Jev tags are suggestions. The
December 16 snapshot contains 392 owned and 133 followed public playlists.

`public-playlists.ts` runs on the Mac against the read-only supplemental SQLite
archive. It admits only `public === true`, deduplicates playlist IDs, and emits
public metadata plus six cached tracks as classification evidence. Do not commit
that evidence or the original archive.

`playlist-tags.ts` records the taxonomy and the four questions used with
`jev-1.14.0`. Each playlist is judged independently. A tag is accepted only when
its companion Noul is at least 0.7 and its Choice probability is at least 0.6.
Missing evidence, mixed playlists and uncertain answers remain untagged. Provider
errors are failures, not untagged answers. No model calls run in visitors' browsers.

`build-public-catalog.ts` reads `.cache/music-public-source.json` and
`.cache/music-tags.json`, checks classification coverage, strips evidence and
writes `apps/spotify/src/playlist-catalog.json`.

The six-cover initial shelf is replaced by a searchable, paged catalogue.
`playlists.ts` owns filtering; `PublicShelf.ts` owns controls and presentation.
The same UI runs locally and publicly.

## One-way sync target

Spotify -> metadata snapshot -> changed playlist tracks -> optional Jev tags ->
public projection. Keep user overrides separate and authoritative over suggested
tags. Compare Spotify snapshot IDs before fetching tracks or reclassifying.
Publish a complete projection atomically; a failed sync retains the last good one.
Store sync errors, observation time and source snapshots independently of public
metadata. Deletions or privacy changes remove entries only after a successful,
complete source enumeration, not a failed or partial page fetch.

The production grant currently reads playback only. Scheduled playlist sync needs
a separate, explicitly approved grant, storage and deployment. This catalogue does
not silently expand that grant or move the private listening archive.
