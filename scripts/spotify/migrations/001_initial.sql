CREATE TABLE IF NOT EXISTS spotify_imports (
  id TEXT PRIMARY KEY,
  archive_sha256 TEXT NOT NULL,
  manifest_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS spotify_listening_events (
  id TEXT PRIMARY KEY,
  ended_at TEXT NOT NULL,
  ms_played INTEGER NOT NULL CHECK (ms_played >= 0),
  kind TEXT NOT NULL CHECK (kind IN ('track', 'episode')),
  uri TEXT NOT NULL,
  title TEXT,
  artist TEXT,
  album TEXT,
  show TEXT,
  private_session INTEGER CHECK (private_session IN (0, 1)),
  offline INTEGER CHECK (offline IN (0, 1)),
  offline_timestamp REAL,
  skipped INTEGER CHECK (skipped IN (0, 1)),
  shuffle INTEGER CHECK (shuffle IN (0, 1)),
  platform TEXT,
  country TEXT,
  reason_start TEXT,
  reason_end TEXT,
  data_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS spotify_listening_sources (
  import_id TEXT NOT NULL REFERENCES spotify_imports(id),
  source TEXT NOT NULL,
  event_id TEXT NOT NULL REFERENCES spotify_listening_events(id),
  media TEXT NOT NULL CHECK (media IN ('audio', 'video')),
  original_source TEXT,
  PRIMARY KEY (import_id, source)
);

CREATE INDEX IF NOT EXISTS spotify_listening_events_ended_at ON spotify_listening_events(ended_at);
CREATE INDEX IF NOT EXISTS spotify_listening_sources_event_id ON spotify_listening_sources(event_id);

CREATE TABLE IF NOT EXISTS spotify_library_items (
  import_id TEXT NOT NULL REFERENCES spotify_imports(id),
  kind TEXT NOT NULL CHECK (kind IN ('tracks', 'albums', 'artists', 'playlists')),
  row_number INTEGER NOT NULL,
  spotify_id TEXT NOT NULL,
  data_json TEXT NOT NULL,
  PRIMARY KEY (import_id, kind, row_number)
);

CREATE INDEX IF NOT EXISTS spotify_library_items_spotify_id ON spotify_library_items(kind, spotify_id);
