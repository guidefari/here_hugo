# Cloud listening history

The production Worker owns collection. No Mac, local SQLite file, browser,
Spotuify process or admin terminal needs to remain online.

## Runtime and storage

- The existing minute cron continues updating public now-playing.
- Every fifth scheduled minute also runs Spotify history collection.
- `HISTORY` binds the private Alchemy-owned D1 database
  `here-spotify-history-prod`.
- Drizzle owns the application schema and queries. Alchemy applies generated
  migrations from `packages/spotify-api/history-migrations`.
- The public catalogue, visibility, tags and existing private archives are not
  migrated or overwritten. No history HTTP endpoint is exposed.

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

Historical archive migration, private charts and additional services remain
separate work. Admin computers may submit manual imports later; they are not
collection infrastructure.
