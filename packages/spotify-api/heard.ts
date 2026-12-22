import type { D1Database } from "@cloudflare/workers-types";
import { Schema } from "effect";

export interface HeardTrack {
  readonly uri: string;
  readonly title: string;
  readonly artist: string;
  readonly album: string;
}

const Latest = Schema.NullOr(
  Schema.Struct({ observedAt: Schema.Int, checkedAt: Schema.Int, uri: Schema.String }),
);
const decodeLatest = Schema.decodeUnknownSync(Latest);
const continuousMs = 150_000;

export async function recordHeard(db: D1Database, track: HeardTrack, at: number) {
  const latest = decodeLatest(
    await db
      .prepare(
        `SELECT observed_at AS observedAt, checked_at AS checkedAt, songs ->> '$[0].uri' AS uri
         FROM listening_observations WHERE source='spotify' ORDER BY observed_at DESC LIMIT 1`,
      )
      .first(),
  );
  if (latest && latest.checkedAt >= at) {
    return;
  }
  if (latest?.uri === track.uri && at - latest.checkedAt <= continuousMs) {
    await db
      .prepare(
        `UPDATE listening_observations SET checked_at=max(checked_at,?)
         WHERE source='spotify' AND observed_at=?`,
      )
      .bind(at, latest.observedAt)
      .run();
    return;
  }
  const { uri, title, artist, album } = track;
  await db
    .prepare(
      `INSERT INTO listening_observations(source,observed_at,checked_at,reason,added_count,songs)
       VALUES('spotify',?,?,'uncertain',NULL,?) ON CONFLICT DO NOTHING`,
    )
    .bind(at, at, JSON.stringify([{ uri, title, artist, album }]))
    .run();
}
