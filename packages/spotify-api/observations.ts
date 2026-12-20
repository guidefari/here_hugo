import { Schema } from "effect";
import type { D1Database } from "@cloudflare/workers-types";
import { AppleRecent } from "./listening";

type Songs = (typeof AppleRecent.Type)["songs"];
const Checkpoint = Schema.Struct({
  observedAt: Schema.Int,
  checkedAt: Schema.Int,
  songs: Schema.fromJsonString(AppleRecent.fields.songs),
});
const decodeCheckpoint = Schema.decodeUnknownSync(Schema.NullOr(Checkpoint));

export function reconcileWindow(before: Songs, after: Songs) {
  if (!before.length || !after.length) {
    return null;
  }
  for (let start = 0; start < after.length; start++) {
    const overlap = Math.min(before.length, after.length - start);
    if (after.slice(start, start + overlap).every((song, i) => song.id === before[i]?.id)) {
      if (start === 0) {
        return 0;
      }
      if (overlap < 2 && before.length > 1) {
        return null;
      }
      return start;
    }
  }
  return null;
}

function change(previous: typeof Checkpoint.Type | null, page: typeof AppleRecent.Type) {
  if (!previous) {
    return { reason: "baseline", added: null };
  }
  if (page.checkedAt - previous.checkedAt > 300_000) {
    return { reason: "gap", added: null };
  }
  const added = reconcileWindow(previous.songs, page.songs);
  if (added === null || (added === 0 && page.songs.length !== previous.songs.length)) {
    return { reason: "uncertain", added: null };
  }
  return { reason: "advanced", added };
}

export async function recordAppleWindow(db: D1Database, input: typeof AppleRecent.Type) {
  const page = Schema.decodeUnknownSync(AppleRecent)(input);
  if (!page.songs.length) {
    return "empty";
  }
  const latest = `SELECT observed_at AS observedAt, checked_at AS checkedAt, songs
 FROM listening_observations WHERE source='apple_music' ORDER BY observed_at DESC LIMIT 1`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const previous = decodeCheckpoint(await db.prepare(latest).first());
    if (previous && previous.checkedAt >= page.checkedAt) {
      return "stale";
    }
    const { reason, added } = change(previous, page);
    const unchanged = previous && added === 0;
    const guard = `(SELECT checked_at FROM listening_observations
     WHERE source='apple_music' ORDER BY observed_at DESC LIMIT 1) IS ?`;
    const statement = unchanged
      ? db
          .prepare(
            `UPDATE listening_observations SET checked_at=? WHERE source='apple_music' AND observed_at=? AND ${guard}`,
          )
          .bind(page.checkedAt, previous.observedAt, previous.checkedAt)
      : db
          .prepare(`INSERT INTO listening_observations(source,observed_at,checked_at,reason,added_count,songs)
       SELECT 'apple_music',?,?,?,?,? WHERE ${guard}`)
          .bind(
            page.checkedAt,
            page.checkedAt,
            reason,
            added,
            JSON.stringify(page.songs),
            previous?.checkedAt ?? null,
          );
    const result = await statement.run();
    if (result.meta.changes === 1) {
      return unchanged ? "unchanged" : reason;
    }
  }
  throw new Error("Concurrent listening observations");
}
