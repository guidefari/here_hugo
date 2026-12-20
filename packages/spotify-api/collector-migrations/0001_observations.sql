CREATE TABLE listening_observations (
  source TEXT NOT NULL,
  observed_at INTEGER NOT NULL,
  checked_at INTEGER NOT NULL CHECK (checked_at >= observed_at),
  reason TEXT NOT NULL CHECK (reason IN ('baseline', 'advanced', 'gap', 'uncertain')),
  added_count INTEGER CHECK (added_count > 0),
  songs TEXT NOT NULL CHECK (json_valid(songs)),
  PRIMARY KEY (source, observed_at)
);
