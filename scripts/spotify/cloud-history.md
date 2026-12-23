# Cloud listening history

The production Worker owns collection. No Mac, local SQLite file, browser,
Spotuify process or admin terminal needs to remain online.

## Runtime and storage

- The existing minute cron continues updating public now-playing.
- Every fifth scheduled minute also runs Spotify history collection.
- Liked Songs polling and one 40-song membership check run every 30 minutes.
  Refusals on December 23, 2026 indicate that Spotify counts them in the same
  24-hour quota as play history. Polling them every 5 and 15 minutes exhausted
  that quota and stopped history for hours. Spotify does not publish the limit,
  and [shares it across every app on the developer account](https://developer.spotify.com/documentation/web-api/concepts/rate-limits).
  A full membership cycle takes about 8.5 days for 16,000 songs.
- `HISTORY` binds the private Alchemy-owned D1 database
  `here-spotify-history-prod`.
- Drizzle owns the application schema and queries. Alchemy applies generated
  migrations from `packages/spotify-api/history-migrations`.
- The public catalogue, visibility, tags and existing private archives are not
  migrated or overwritten.
- With the owner's explicit public-by-default approval, `/api/listening` exposes
  recent plays, artist/album/track charts and sanitized collection health.
  Account IDs, credentials, leases and administrative endpoints remain private.

`history.ts` owns collection policy and typed failures. `history-spotify.ts`
adapts OpenSound and the existing cloud OAuth grant. `history-d1.ts` owns D1
persistence. Raw bindings remain at the Worker composition boundary.

## Collection guarantees and limits

The durable resume checkpoint is the newest committed play timestamp. Requests
overlap it by five minutes. `(account_id, played_at, uri)` deduplicates replay
without collapsing repeat listens at different times. Inserts and checkpoint
updates commit in one D1 batch transaction.

A guarded two-minute database lease excludes concurrent collectors. The next cron
can acquire an expired lease after an interrupted run. Stale leases cannot insert
plays or move the checkpoint. A lost acknowledgement is safe to replay.

Provider requests are outside the transaction. A pass reads at most 20 pages of
50 observations within a 45-second provider budget. Each page retains the existing
ten-second deadline and bounded OpenSound retries. Source cancellation reaches the
SDK request. Failed pages never advance the checkpoint.

D1 does not accept per-query cancellation. An uncertain batch result is reconciled
by the next scheduled pass using the committed checkpoint and unique play key,
not by blindly replaying a write under a new logical identity.

Spotify's recently-played endpoint has a finite available history. It does not
prove uninterrupted coverage, expose listening duration or skips, or include
podcast episodes. Long interruptions with a full returned page that does not reach
the checkpoint retain a `coverage_warning_at` marker for review. This is potential
missing coverage, not a claim that listening definitely occurred in the gap.
An initial collection imports only what Spotify currently makes available.

Query budget: two lease statements and one batch containing an insert-select and
checkpoint update, independent of play count. JSON expansion keeps one bounded
batch within D1's parameter limit. The composite play key supports replay checks
and account-scoped chronological reads.

## Authorization

The existing playback-only grant remains usable. History is blocked until Spotify
explicitly grants both `user-read-playback-state` and `user-read-recently-played`.
Refreshing a token cannot expand its stored permission set.

From any trusted admin machine with the existing Cloudflare environment:

```sh
bun scripts/spotify/prepare-history-consent.ts
```

The script prepares a ten-minute PKCE request using the existing client and
callback. It prints a Spotify consent URL, never a token, verifier or callback
code. Only the owner completes consent. The callback verifies the exact requested
scope set, the same Spotify account, playback and history access before replacing
the grant. Failure preserves the existing connection.

## Health and verification

```sh
bun scripts/spotify/history-status.ts
bun x tsc --project packages/spotify-api/tsconfig.json
bun x tsc --project scripts/spotify/tsconfig.json
bun --bun x vitest run packages/spotify-api apps/spotify/worker --maxWorkers=2
```

Admin status uses the Cloudflare control plane, not a public route. It reports
stored play count, checkpoint, last success, sanitized failure reason, active
lease and potential coverage warning. Empty or stale collection is never reported
as healthy merely because the Worker deployed.

Integration tests run the real D1 binding in workerd through Miniflare, including
the generated migration, transaction rollback, deduplication, repeat listens,
interrupted leases and account isolation. Miniflare is used directly under the
repository's Vitest 5 suite rather than introducing a second test runner.

## Archive and saved music

The December 2026 backfill uses the same account and play keys as the live
collector. It leaves the collection checkpoint alone. The Spotify history
starts July 26, 2018 and ends December 7, 2026. The recent-play snapshot
resumes December 13. Missing days in that interval have unknown coverage.

The backfill counts music tracks with positive playback time, including
short skips. It excludes private sessions, podcasts and zero-duration
events. Repeats of the same track ending in the same second use successive
milliseconds within that second for pagination. These offsets are synthetic.

The Last.fm export already linked 35,065 scrobbles to Spotify. For the
remaining rows, the import compares normalized artist and title, suppresses
matches near private plays and pairs each unmatched Spotify play at most
once within 30 seconds of its start or end. The overlap estimate can miss
delayed scrobbles. Unresolved recordings use a Last.fm key and have no
Spotify link. The original exports remain private.

`/api/listening/archive` pages through the entire timeline.
`/api/listening/saved` searches a snapshot by service and kind. Spotify
tracks use `saved_tracks`; Spotify playlists retain the existing catalogue
and exclusions. `library_entries` holds other saved metadata, including only
playlists marked public. The minute cron does not refresh library snapshots.

## Public listening

The homepage leads with listening; playlists remain a secondary view. The public
read-only endpoint accepts `days=7`, `30` (default) or `90`, and an opaque
`cursor` from its previous response. Recent pages contain at most 30 plays.
The cursor fixes the window end and orders by `(played_at, uri)` descending.
It expires after one day. Newly collected plays appear on refresh, not inside
an older page's fixed window.

One request uses one D1 batch of six SELECT statements: summary, recent page
(31-row probe), three top-ten charts and collection health. All play reads use
the collector account from `history_sync`, the selected time window and the
same exclusion policy. Existing `(account_id, played_at, uri)` primary-key
index supports chronological range access. Aggregates necessarily scan the
account's selected time range and use temporary grouping/sort structures;
they do not run one query per row. No schema changes are required.

Artist credits use Spotify's stored display string. Albums group by artist
credit and album title, not Spotify album ID, which the collector does not
currently store. Track charts group by Spotify track URI. Counts are observed
plays, not completed listens, hours or lifetime totals.

### Monthly artist, album and track views

The site has Recent, Artists, Albums, Tracks and Playlists views addressed by
hash routes such as `#/albums?month=2026-12`. Recent uses `days=90` on the
endpoint above. The entity views use `GET /api/listening/entities` with
`kind=artists|albums|tracks`, `month=YYYY-MM`, an integer `offset` (minutes
east of UTC, computed by the browser for that month so boundaries match the
visitor's calendar) and an opaque `cursor`.

A month is the half-open range `[start, next start)` in that offset. For the
current month the first page fixes `until` at the request time and the cursor
carries it, so rows collected mid-pagination do not shift later pages. Pages
hold at most 20 entities ordered by plays descending then group key ascending
(keyset cursor, no offset scanning), so every entity in the month is reachable
exactly once. Responses carry the month's distinct entity total, its play total
and the earliest visible play, which drives the month list. All three reads run
in one D1 batch and use the same collector account and removal policy as the
other endpoint. Invalid kind, month, offset or cursor return 400; unreadable
visibility returns 503. Aggregation scans the account's rows for the month and
needs no schema change. Month offsets assume a fixed UTC offset across the
month.

### Artwork

Cover images are public Spotify oEmbed thumbnails for track URIs already shown
in the response. Nothing is stored. Per request the Worker makes at most 20
oEmbed lookups (one per distinct album in a recent page, one per row in an
entity page), four at a time, abandoning unfinished work after four seconds, so
worst-case subrequests are 22 (one visibility KV read, one D1 batch, 20 lookups)
against a Free-plan cap of 50. Lookups use Cloudflare fetch caching (30 days for
found, one hour for 404, none for 5xx). Rows beyond the budget, failures and
timeouts render without artwork. Artists have no portrait source: an artist row
shows the cover of one of its recorded tracks.

### Limits

- Charts and lists count observed plays from Spotify's recently-played feed, not
  listening minutes, skips or podcasts.
- The database holds newly collected observations, not a complete lifetime
  history. Existing historical archives have not been imported.
- Artists use Spotify's full artist-credit string, so collaborations appear as
  separate entries. Albums group by album title and artist credit, so the same
  release credited differently appears more than once.
- If collection is interrupted, `coverage_warning_at` is set and the interface
  warns that plays may be missing; sync older than 15 minutes shows as delayed.

Requests use `no-store`, allowing visibility policy to take effect without a
public response-cache purge. Visible pages refresh every five minutes while
open; an explicit refresh also updates listening.

### Explicit removals

Existing playlist visibility remains separate and unchanged. Listening removals
apply to recent plays, all charts, summary totals and now-playing, without
deleting durable history. The private `CURRENT` KV key `listening:hidden`
contains an exclusion policy:

```json
{
  "tracks": ["spotify:track:1234567890123456789012"],
  "artists": ["Exact stored artist credit"],
  "albums": [{ "artist": "Exact stored artist credit", "album": "Exact album title" }]
}
```

From a trusted admin machine:

```sh
bun scripts/spotify/listening-visibility.ts /path/to/private-policy.json
```

This replaces the entire exclusion policy, so retain existing removals in the
file. An absent policy means public by default. Invalid or unavailable policy
fails closed with 503, not a public fallback. Allow Cloudflare KV propagation
and refresh already loaded pages; this cannot retract copies visitors already
saved. Exclusion administration has no public write route. Local archives,
source playlist membership and historical imports are not changed.
