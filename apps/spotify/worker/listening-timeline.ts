import type { D1Database } from "@cloudflare/workers-types";
import { DateTime, Effect, Match, Option, Schema } from "effect";
import { ListeningCursor } from "../../../packages/spotify-api/listening";
import type { ListeningVisibility } from "../../../packages/spotify-api/listening";
import { readListeningArchive } from "../../../packages/spotify-api/listening-archive-d1";
import { Observation, shiftDay, validDay } from "../shared/timeline";
import type { TimelineEntry, TimelinePage } from "../shared/timeline";
import { albumGroups, artworkFor } from "./artwork";
import type { ArtworkLookup } from "./artwork";
import { listeningVisibility } from "./listening-visibility";
import { playedLabels } from "./bandcamp-played-labels";
import { bandcampReleases, withBandcampLink, withLabel } from "./bandcamp-releases";
import { loadLikeAssociations, playRefs } from "./listening-refs";
import type { Store } from "./poll";

const pageSize = 30;
const position = Match.type<typeof TimelineEntry.Type>().pipe(
  Match.discriminatorsExhaustive("kind")({
    play: ({ playedAt, uri }) => ({ at: playedAt, uri }),
    observation: ({ observedAt }) => ({ at: observedAt, uri: "" }),
  }),
);
const archiveGap = { start: Date.UTC(2026, 11, 8), end: Date.UTC(2026, 11, 13) };
const Cursor = Schema.Struct({
  ...ListeningCursor.fields,
  day: Schema.String,
  zone: Schema.String,
});
const decodeCursor = Schema.decodeUnknownOption(Schema.fromJsonString(Cursor));
const decodeWindows = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({
      ...Observation.fields,
      songs: Schema.fromJsonString(Observation.fields.songs),
    }),
  ),
);

function range(params: URLSearchParams, now: number) {
  const day = params.get("day") ?? "";
  const zone = params.get("zone") ?? "";
  const raw = params.get("cursor");
  if (
    !validDay(day) ||
    day < "1970-01-01" ||
    !zone ||
    zone.length > 100 ||
    (raw?.length ?? 0) > 1024
  ) {
    return null;
  }
  const options = { timeZone: zone, adjustForTimeZone: true };
  const first = DateTime.makeZoned(day, options);
  const next = DateTime.makeZoned(shiftDay(day, 1), options);
  if (Option.isNone(first) || Option.isNone(next) || DateTime.formatIsoDate(first.value) !== day) {
    return null;
  }
  const since = DateTime.toEpochMillis(first.value);
  const end = DateTime.toEpochMillis(next.value);
  const until = Math.min(now, end - 1);
  if (since > until) {
    return null;
  }
  const decoded = raw === null ? Option.some(null) : decodeCursor(raw);
  if (Option.isNone(decoded)) {
    return null;
  }
  const cursor = decoded.value;
  if (
    cursor &&
    (cursor.day !== day ||
      cursor.zone !== zone ||
      cursor.until > until ||
      cursor.at < since ||
      cursor.at > cursor.until)
  ) {
    return null;
  }
  return { day, zone, since, until: cursor?.until ?? until, cursor };
}

async function observations(
  db: D1Database,
  hidden: typeof ListeningVisibility.Type,
  since: number,
  until: number,
) {
  const rows = await db
    .prepare(`
    SELECT 'observation' AS kind, observed_at AS observedAt, checked_at AS checkedAt, reason,
      (SELECT json_group_array(json(song.value) ORDER BY song.key)
       FROM json_each(o.songs) song
       WHERE (o.reason != 'advanced' OR song.key < o.added_count)
         AND 'apple:song:' || (song.value ->> '$.id') NOT IN (SELECT value FROM json_each(?1))
         AND song.value ->> '$.url' NOT IN (SELECT value FROM json_each(?1))
         AND song.value ->> '$.artist' NOT IN (SELECT value FROM json_each(?2))
         AND NOT EXISTS (SELECT 1 FROM json_each(?3) album
           WHERE album.value ->> '$.artist' = song.value ->> '$.artist'
             AND album.value ->> '$.album' = song.value ->> '$.album')) AS visibleSongs
    FROM listening_observations o
    WHERE source = 'apple_music' AND observed_at BETWEEN ?4 AND ?5 AND visibleSongs != '[]'
    ORDER BY observed_at DESC LIMIT ?6
  `)
    .bind(
      JSON.stringify(hidden.tracks),
      JSON.stringify(hidden.artists),
      JSON.stringify(hidden.albums),
      since,
      until,
      pageSize + 1,
    )
    .all();
  return decodeWindows(
    rows.results.map(({ visibleSongs, ...row }) => ({ ...row, songs: visibleSongs })),
  );
}

export async function listeningTimeline(
  request: Request,
  db: D1Database | undefined,
  current: Store,
  now: number,
  artwork?: ArtworkLookup,
) {
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (request.method !== "GET") {
    return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
  }
  const input = range(new URL(request.url).searchParams, now);
  if (!input) {
    return new Response(null, { status: 400, headers });
  }
  if (!db) {
    return new Response(null, { status: 503, headers });
  }
  const { day, zone, since, until, cursor } = input;
  try {
    const hidden = await Effect.runPromise(listeningVisibility(current));
    let observedThrough = until;
    if (cursor) {
      observedThrough = cursor.uri === "" ? cursor.at - 1 : cursor.at;
    }
    const [plays, windows] = await Promise.all([
      Effect.runPromise(
        readListeningArchive(db, { hidden, since, now: until, cursor, limit: pageSize + 1 }),
      ),
      observations(db, hidden, since, observedThrough),
    ]);
    const merged = [
      ...plays.recent.map(
        (play) => ({ kind: "play", ...play }) satisfies typeof TimelineEntry.Type,
      ),
      ...windows,
    ].sort((a, b) => position(b).at - position(a).at);
    const pageEntries = merged.slice(0, pageSize);
    const links = pageEntries.some((entry) => entry.kind === "play")
      ? await Effect.runPromise(loadLikeAssociations(current, hidden))
      : null;
    const uris = pageEntries.map((entry) => (entry.kind === "play" ? entry.uri : null));
    const [releases, labels] = await Promise.all([
      Effect.runPromise(bandcampReleases(db, uris)),
      Effect.runPromise(playedLabels(current, uris)),
    ]);
    const entries = pageEntries.map((entry) =>
      entry.kind === "play"
        ? withLabel(withBandcampLink({ ...entry, ...playRefs(entry, links) }, releases), labels)
        : entry,
    );
    const visiblePlays = entries.filter((entry) => entry.kind === "play");
    const last = entries.at(-1);
    const nextCursor =
      last && merged.length > pageSize
        ? JSON.stringify({ day, zone, until, ...position(last) })
        : null;
    const warning = plays.health.coverageWarningAt;
    const lastSync = plays.health.lastSuccessAt;
    const covers = artwork
      ? await Effect.runPromise(artworkFor(albumGroups(visiblePlays), artwork))
      : {};
    return Response.json(
      {
        day,
        zone,
        entries,
        nextCursor,
        coverageWarning:
          (warning !== null && warning >= since && warning <= until) ||
          (until === now && (lastSync === null || now - lastSync >= 900_000)) ||
          (since < archiveGap.end && until >= archiveGap.start),
        artwork: { ...covers, ...releases.artwork },
      } satisfies typeof TimelinePage.Type,
      { headers },
    );
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
