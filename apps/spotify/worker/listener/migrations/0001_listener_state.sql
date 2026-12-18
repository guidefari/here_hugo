CREATE TABLE listener_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  generation TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  grant_ciphertext TEXT,
  access_expires_at INTEGER,
  pending_state TEXT,
  draft_id TEXT,
  refresh_owner TEXT,
  refresh_deadline INTEGER,
  CHECK ((grant_ciphertext IS NULL) = (access_expires_at IS NULL)),
  CHECK ((refresh_owner IS NULL) = (refresh_deadline IS NULL)),
  CHECK (refresh_owner IS NULL OR grant_ciphertext IS NOT NULL)
) STRICT;

CREATE INDEX listener_sessions_expiry ON listener_sessions(expires_at, id);

CREATE TABLE listener_auth_attempts (
  state TEXT PRIMARY KEY NOT NULL,
  session_id TEXT NOT NULL UNIQUE REFERENCES listener_sessions(id) ON DELETE CASCADE,
  generation TEXT NOT NULL,
  verifier_ciphertext TEXT NOT NULL,
  return_to TEXT NOT NULL,
  draft_id TEXT,
  expires_at INTEGER NOT NULL
) STRICT;

CREATE INDEX listener_auth_attempts_expiry ON listener_auth_attempts(expires_at, state);

CREATE TABLE listener_reminder_requests (
  request_id TEXT PRIMARY KEY NOT NULL,
  session_id TEXT NOT NULL,
  generation TEXT NOT NULL,
  input_digest TEXT NOT NULL,
  command_ciphertext TEXT NOT NULL,
  outcome_ciphertext TEXT,
  outcome TEXT CHECK (outcome IN ('acknowledged', 'rejected')),
  replay_until INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  attempt TEXT,
  attempt_deadline INTEGER,
  CHECK (replay_until < expires_at),
  CHECK ((attempt IS NULL) = (attempt_deadline IS NULL)),
  CHECK ((outcome IS NULL) = (outcome_ciphertext IS NULL)),
  CHECK (outcome IS NULL OR attempt IS NULL)
) STRICT;

CREATE INDEX listener_reminder_requests_expiry ON listener_reminder_requests(expires_at, request_id);

CREATE TABLE listener_rate_limits (
  bucket TEXT PRIMARY KEY NOT NULL,
  count INTEGER NOT NULL CHECK (count > 0),
  expires_at INTEGER NOT NULL
) STRICT;

CREATE INDEX listener_rate_limits_expiry ON listener_rate_limits(expires_at, bucket);
