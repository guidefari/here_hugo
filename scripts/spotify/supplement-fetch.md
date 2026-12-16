# Spotify supplemental fetch

This Mac-specific script reads the existing Spotuify Spotify access token and makes
read-only Spotify Web API requests. It writes private data to
`~/.local/share/spotify-guidefari/supplement/supplement.sqlite`. It does not read
or modify `listening.sqlite`. Token refresh and authorization are managed outside
this script.

Before the first run, create the private directory and a snapshot of the local
Spotuify cache. The destination must not already exist. This preserves the
playlist snapshot and item data used to avoid refetching complete playlists.

```sh
umask 077
mkdir -p "$HOME/.local/share/spotify-guidefari/supplement"
chmod 700 "$HOME/.local/share/spotify-guidefari/supplement"
target="$HOME/.local/share/spotify-guidefari/supplement/supplement.sqlite"
test ! -e "$target" || exit 1
sqlite3 "$target" "
ATTACH DATABASE 'file:/Users/guidefari/Library/Application%20Support/spotuify/cache.sqlite3?mode=ro' AS source;
BEGIN;
CREATE TABLE library_items AS SELECT * FROM source.library_items;
CREATE TABLE playlists AS SELECT * FROM source.playlists;
CREATE TABLE playlist_items AS SELECT * FROM source.playlist_items;
CREATE TABLE media_items AS SELECT * FROM source.media_items
WHERE uri IN (SELECT item_uri FROM source.library_items UNION SELECT item_uri FROM source.playlist_items);
COMMIT;
PRAGMA integrity_check;
"
chmod 600 "$target"
```

The cache schema must provide `playlists` with `id`, `snapshot_id`,
`tracks_accessible`, and `tracks_total`, and `playlist_items` with `playlist_id`
and `snapshot_id_at_fetch`. The script creates `spotify_api_pages` and
`spotify_api_failures` itself. The other copied cache tables preserve useful
library and media metadata but are not required for the playlist cache check.
Use the actual absolute cache path in the URI if the Mac username differs.

From the repository root, run the phases in order:

```sh
bun run scripts/spotify/supplement-fetch.ts saved-tracks
bun run scripts/spotify/supplement-fetch.ts playlists
bun run scripts/spotify/supplement-fetch.ts playlist-items
```

Omitting the argument fetches saved tracks and the playlist listing, but not
playlist contents. API responses are stored as JSON pages in
`spotify_api_pages`, keyed by resource and offset. Playlist contents use
`playlist:<Spotify ID>` resources. The final phase skips cached playlists only
when their snapshot and item count match; failures are recorded in
`spotify_api_failures`. Prefer a complete API playlist resource over cached
entries for that playlist rather than combining both sets.

The API may reject requests because of authorization, rate limits, or playlist
access restrictions. Check failures, page counts, uniqueness, and SQLite
integrity before treating an import as complete. The source library can change
while pages are fetched, so matching totals alone do not prove a consistent
point-in-time snapshot.
