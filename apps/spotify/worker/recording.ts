import type { D1Database } from "@cloudflare/workers-types";
import { qualifiesForScrobble } from "@planetaryescape/opensound";
import { Effect, Schema } from "effect";
import { AppleRecent, ListeningPlay } from "../../../packages/spotify-api/listening";
import type { ListeningVisibility } from "../../../packages/spotify-api/listening";
import { SavedTrack, savedTrackUri } from "../../../packages/spotify-api/saved-library";
import { countsAsPlay, liveFrom } from "../shared/atlas";
import { RecordingPage } from "../shared/recording";
import { Catalogue } from "../src/playlists";
import { Snapshot, snapshotKey } from "./apple-snapshot";
import { artworkFor } from "./artwork";
import type { ArtworkLookup } from "./artwork";
import { loadLikeAssociations, playRefs } from "./listening-refs";
import type { LikeAssociations } from "./listening-refs";
import { listeningVisibility } from "./listening-visibility";
import type { Store } from "./poll";
import { ArchiveItem, bucket } from "./recording-archive";
import {
  appleEdition,
  decodeDirectory,
  directoryKey,
  spotifyEdition,
  visible,
} from "./recording-directory";
import type { Edition } from "./recording-directory";
import { releaseMetadata } from "./record-labels";
import { memoizeByRaw } from "./hot-cache";

const part = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)),
);
const item = Schema.decodeUnknownSync(ArchiveItem);
const decodeLikes = memoizeByRaw(
  Schema.decodeUnknownSync(
    Schema.fromJsonString(Schema.Struct({ tracks: Schema.Array(SavedTrack) })),
  ),
);
const decodeCatalogue = memoizeByRaw(Schema.decodeUnknownSync(Schema.fromJsonString(Catalogue)));
const decodeApple = memoizeByRaw(Schema.decodeUnknownSync(Schema.fromJsonString(Snapshot)));
const decodeDirectoryIndexed = memoizeByRaw((raw: string) => {
  const directory = decodeDirectory(raw);
  const byId = new Map<string, (typeof directory.groups)[number]>();
  for (const items of directory.groups) {
    for (const edition of items) {
      byId.set(edition.id, items);
    }
  }
  return { directory, byId };
});
const recent = Schema.decodeUnknownSync(Schema.fromJsonString(AppleRecent));
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const empty = (status: number) => new Response(null, { status, headers });
const likesKey = "spotify:likes:v1";

function readingLikesOnce(store: Store): Store {
  let likes: Promise<string | null> | undefined;
  return {
    get: (key) => {
      if (key !== likesKey) {
        return store.get(key);
      }
      likes ??= store.get(key);
      return likes;
    },
    put: (key, value, options) => store.put(key, value, options),
  };
}

function editionRefs(
  edition: Pick<Edition, "url" | "artist" | "album">,
  links: LikeAssociations | null,
) {
  const uri = savedTrackUri(edition.url);
  return uri ? playRefs({ uri, artist: edition.artist, album: edition.album }, links) : {};
}

type Page = typeof RecordingPage.Type;
type PrimaryFields = {
  -readonly [Key in "primaryAlbum" | "primaryAlbumRef" | "primaryArtistRefs"]?: Page[Key];
};

function primaryFields(primary: Edition, links: LikeAssociations | null) {
  const { albumRef, artistRefs } = editionRefs(primary, links);
  const fields: PrimaryFields = { primaryAlbum: primary.album };
  if (albumRef) {
    fields.primaryAlbumRef = albumRef;
  }
  if (artistRefs) {
    fields.primaryArtistRefs = artistRefs;
  }
  return fields;
}

async function appleSong(id: string, store: Store, db: D1Database) {
  const songId = id.slice(6);
  const raw = await store.get(snapshotKey("track"));
  const saved = raw && decodeApple(raw).items.find((t) => t.url?.endsWith(`/song/${songId}`));
  if (saved) {
    return appleEdition(saved);
  }
  const current = await store.get("apple:recent");
  const song = current && recent(current).songs.find((s) => s.id === songId);
  if (song) {
    return appleEdition({ ...song, image: song.artwork });
  }
  const row = await db
    .prepare(`SELECT title,artist,album,url FROM library_entries
    WHERE account_id=(SELECT account_id FROM history_sync WHERE source='spotify')
    AND service='apple_music' AND kind='track' AND url LIKE ?
    UNION ALL
    SELECT s.value ->> '$.title',s.value ->> '$.artist',s.value ->> '$.album',s.value ->> '$.url'
    FROM listening_observations o,json_each(o.songs) s
    WHERE o.source='apple_music' AND s.value ->> '$.id'=? LIMIT 1`)
    .bind(`%/song/${songId}`, songId)
    .first();
  if (!row) {
    return null;
  }
  const data = Schema.decodeUnknownSync(
    Schema.Struct({
      title: Schema.String,
      artist: Schema.String,
      album: Schema.String,
      url: Schema.String,
    }),
  )(row);
  return appleEdition({ ...data, image: null });
}

async function history(
  ids: ReadonlyArray<string>,
  store: Store,
  db: D1Database,
  hidden: typeof ListeningVisibility.Type,
  now: number,
) {
  const events: Array<{ at: number; ms: number | null; uri: string }> = [];
  const playlists = new Set<string>();
  const editions = new Map<string, Edition>();
  if (!ids.length) {
    return { events, playlists, editions };
  }
  const uris = ids.map((id) => `spotify:track:${id}`);
  const live = db
    .prepare(`SELECT played_at AS playedAt,uri,title,artist,album FROM listening_plays
    WHERE account_id=(SELECT account_id FROM history_sync WHERE source='spotify')
    AND played_at BETWEEN ? AND ? AND uri IN (SELECT value FROM json_each(?)) ORDER BY played_at DESC`)
    .bind(liveFrom, now, JSON.stringify(uris))
    .all();
  const [rows, parts] = await Promise.all([
    live,
    Promise.all(
      [...new Set(ids.map(bucket))].map(async (key) => {
        const raw = await store.get(key);
        if (!raw) {
          throw new Error("Recording archive unavailable");
        }
        return part(raw);
      }),
    ),
  ]);
  for (const play of Schema.decodeUnknownSync(Schema.Array(ListeningPlay))(rows.results)) {
    const id = play.uri.slice(14);
    const edition = spotifyEdition(id, play);
    if (visible(edition, hidden)) {
      editions.set(id, edition);
      events.push({ at: play.playedAt, ms: null, uri: play.uri });
    }
  }
  for (const id of ids) {
    const raw = parts.find((p) => Object.hasOwn(p, id))?.[id];
    if (!raw) {
      continue;
    }
    const archived = item(raw);
    for (const playlist of archived.playlists) {
      playlists.add(playlist);
    }
    for (const segment of archived.history) {
      const edition = spotifyEdition(id, segment);
      if (!visible(edition, hidden)) {
        continue;
      }
      editions.set(id, edition);
      for (const [at, ms] of segment.events) {
        events.push({ at, ms, uri: `spotify:track:${id}` });
      }
    }
  }
  return { events, playlists, editions };
}

function statistics(
  events: Awaited<ReturnType<typeof history>>["events"],
  durations: Readonly<Record<string, number>>,
) {
  const counts = new Map<string, number>();
  let first: number | null = null,
    last: number | null = null,
    measured = 0,
    measuredMs = 0,
    qualified = 0,
    known = 0;
  for (const { at, ms, uri } of events) {
    if (countsAsPlay(ms)) {
      const month = new Date(at).toISOString().slice(0, 7);
      counts.set(month, (counts.get(month) ?? 0) + 1);
      first = Math.min(first ?? at, at);
      last = Math.max(last ?? at, at);
    }
    if (ms === null) {
      continue;
    }
    measured++;
    measuredMs += ms;
    const result = qualifiesForScrobble(durations[uri] ?? null, ms);
    known += Number(result !== null);
    qualified += Number(result === true);
  }
  const months = Array.from(counts, ([month, plays]) => ({ month, plays })).sort((a, b) =>
    b.month.localeCompare(a.month),
  );
  return {
    first,
    last,
    months,
    plays: events.filter((event) => countsAsPlay(event.ms)).length,
    measured,
    measuredMs: measured ? measuredMs : null,
    qualified: known ? qualified : null,
  };
}

async function publicPlaylists(store: Store, ids: Set<string>) {
  const raw = await store.get("catalogue:public");
  if (!raw) {
    return null;
  }
  const catalogue = decodeCatalogue(raw);
  return catalogue.playlists
    .filter(
      (p) =>
        ids.has(p.id) &&
        !catalogue.hidden?.includes(p.id) &&
        p.url === `https://open.spotify.com/playlist/${p.id}`,
    )
    .map(({ title, url }) => ({ title, url }));
}

async function page(id: string, store: Store, db: D1Database, now: number, art?: ArtworkLookup) {
  const [hidden, raw] = await Promise.all([
    Effect.runPromise(listeningVisibility(store)),
    store.get(directoryKey),
  ]);
  const indexed = raw ? decodeDirectoryIndexed(raw) : null;
  const directory = indexed?.directory ?? null;
  const group = indexed?.byId.get(id) ?? [];
  const editions = new Map(group.filter((e) => visible(e, hidden)).map((e) => [e.id, e]));
  if (group.length && !editions.has(id)) {
    return empty(404);
  }
  const apple = id.startsWith("apple:");
  const ids = [...(group.length ? editions.keys() : [id])].filter(
    (key) => !key.startsWith("apple:"),
  );
  const data = await history(ids, store, db, hidden, now);
  const shared = readingLikesOnce(store);
  let primary = editions.get(id) ?? data.editions.get(id);
  if (!primary && apple) {
    primary = (await appleSong(id, store, db)) ?? undefined;
  } else if (!primary) {
    const likes = await shared.get(likesKey);
    const song = likes && decodeLikes(likes).tracks.find((t) => t.trackId === id);
    primary = song ? spotifyEdition(id, song) : undefined;
  }
  if (!primary || !visible(primary, hidden)) {
    return empty(404);
  }
  editions.set(id, primary);
  const list = [...editions.values()];
  const uri = `spotify:track:${ids[0]}`;
  const [credits, playlists, links] = await Promise.all([
    releaseMetadata(store, list),
    ids.length ? publicPlaylists(store, data.playlists) : null,
    ids.length ? Effect.runPromise(loadLikeAssociations(shared, hidden)) : null,
  ]);
  const image = list.find((e) => e.image)?.image ?? credits.find((row) => row?.image)?.image;
  const artwork =
    !image && art && ids.length ? await Effect.runPromise(artworkFor([[uri]], art, true)) : null;
  const result = RecordingPage.make({
    title: primary.title,
    artist: primary.artist,
    image: image ?? artwork?.[uri] ?? null,
    ...primaryFields(primary, links),
    editions: list.map((entry, i) => {
      const { title, artist, album, url } = entry;
      const edition = { title, artist, album, url, ...editionRefs(entry, links) };
      const label = credits[i]?.label;
      return label ? { ...edition, label } : edition;
    }),
    ...statistics(data.events, directory?.durations ?? {}),
    playlists,
  });
  return Response.json(result, { headers });
}

export async function recording(
  request: Request,
  db: D1Database | undefined,
  store: Store,
  now: number,
  art?: ArtworkLookup,
) {
  if (request.method !== "GET") {
    return empty(405);
  }
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^(?:[a-zA-Z0-9]{22}|apple:[1-9]\d{0,19})$/.test(id)) {
    return empty(400);
  }
  if (!db) {
    return empty(503);
  }
  return page(id, store, db, now, art).catch(() => empty(503));
}
