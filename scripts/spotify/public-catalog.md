# Public playlist catalogue

The source snapshot is checked in; the public shelf is served from Cloudflare KV,
not bundled into frontend JavaScript or exposed as a view of private databases.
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
`catalogue-page.ts` owns bounded server filtering and revision-bound cursors.
`PublicShelf.ts` and `PlaylistFilters.ts` own controls and presentation.
The same UI runs locally and publicly.

## Owner publishing

The existing loopback Bun server exposes `GET /api/playlists` and authenticated
same-origin POSTs to `/api/playlists/visibility` and `/api/playlists/publish`.
A per-process local token and exact Origin checks protect mutations. The token
never appears in public responses. The server binds only to `127.0.0.1`.

Public/Hidden buttons save drafts to `playlist-visibility.json` in the private
Mac archive directory, with atomic file replacement and revision checks. Publish
shelf sends only visible metadata to `catalogue:public` in the existing Worker KV.
Spotify playlist privacy is not modified. Publishing uses the existing Mac-to-Linux
SSH connection and Cloudflare credentials on Linux, never browser credentials or
a new hosted administration service. Linux must be reachable to publish.

`publish-catalogue.ts` is the fixed server-side publisher. A rejected publish leaves
the published shelf alone. A timeout can mean the write succeeded without a reply;
check the public shelf before retrying. Local drafts are retained. Republishing
the same draft is idempotent. KV propagation can take about a minute.
Previously public metadata may remain in old browser caches or Git history.

The public API rejects mutations and strips owner-only fields. It returns 48
entries by default, at most 72, plus a cursor tied to filters and the published
revision. Clients use IntersectionObserver with a button fallback and deduplicate
appended IDs. GET retries stop after three attempts, retry only network errors,
429s and 5xx responses, and respect short Retry-After values. Mutations are not
blindly retried. Existing cards stay visible after pagination failures.

## Scheduled sync

With the `playlist-read-private` scope, the Worker lists `/me/playlists` every 30
minutes and republishes `catalogue:public`. No track reads are needed. Only
public playlists are shown, ids in `catalogue:hidden` stay hidden, tags and
sounds are carried over by playlist id, and new playlists start untagged.

A failed or partial listing, a missing hidden list, or a listing more than 10%
smaller than the shelf leaves the last good shelf in place.

To enable it, deploy first, then run
`bun scripts/spotify/prepare-history-consent.ts --playlists` with the Cloudflare
credentials and approve the printed Spotify URL within ten minutes. It keeps the
scopes already granted and seeds the hidden list.

The owner publish flow also writes `catalogue:hidden`. It publishes the checked-in
snapshot, which the next scheduled sync replaces with current Spotify data.
