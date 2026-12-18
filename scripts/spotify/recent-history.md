# Incremental recent-play collection

The independent production collector is described in
[`cloud-history.md`](./cloud-history.md). The collector below is the optional
local archive/admin implementation, not a production runtime dependency.

The local collector runs every five minutes with the existing Spotuify history
grant. Production uses its own explicitly consented cloud grant; no OAuth scope
is silently expanded.

The latest committed `spotify_recent_plays.played_at` is the resume checkpoint.
Requests overlap it by five minutes to catch delayed observations. OpenSound
requests at most 50 entries per page, retries transient API failures within a
ten-second per-page deadline, and follows validated Spotify cursors. Collection
stops at the overlap boundary, end of available results, or an error. Repeated
cursors and more than 20 pages fail the run rather than claiming completion.

All pages are read before the existing SQLite transaction begins. The existing
`(played_at, uri)` key deduplicates overlaps while preserving repeated tracks at
different times. The checkpoint advances only through committed rows, so failed
pages do not move it. No new database schema or cloud archive is introduced.

This records Spotify observations, not listening duration or completed plays.
The endpoint does not supply podcast episodes, skip state or a guaranteed
unlimited historical window. Older gaps still require source exports or explicit
reconciliation; the checkpoint is not proof of complete historical coverage.
