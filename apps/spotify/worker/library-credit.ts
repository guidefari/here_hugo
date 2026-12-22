import type { D1Database } from "@cloudflare/workers-types";
import { and, eq, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Effect, Option, Schema } from "effect";
import { artistCreditsKey, ArtistCreditIndex } from "../../../packages/spotify-api/artist-credits";
import { commaArtistsKey, decodeCommaArtists } from "../../../packages/spotify-api/comma-artists";
import type { BandcampReleases } from "../../../packages/spotify-api/bandcamp-d1";
import { bandcampAlbumUrl } from "./bandcamp-albums";
import { bandcampReleases } from "./bandcamp-releases";
import { historySync, listeningPlays as plays } from "../../../packages/spotify-api/history-schema";
import { LikedSnapshot } from "../../../packages/spotify-api/liked-metadata";
import { hiddenListeningTrack, listeningLink } from "../../../packages/spotify-api/listening";
import type { ListeningVisibility } from "../../../packages/spotify-api/listening";
import { ListeningUnavailable, notHidden } from "../../../packages/spotify-api/listening-d1";
import { LibraryAlbumRef, savedPageSize } from "../../../packages/spotify-api/saved-library";
import { CreditNames, splitSpotifyCredit } from "../shared/credit-split";
import { CreditTarget, CreditTrack } from "../shared/library-credit";
import type { LibraryCreditPage } from "../shared/library-credit";
import {
  commaNamesIn,
  creditSplitter,
  distinctArtistRefs,
  optionalArtistCredits,
  withArtistRefs,
} from "./library-artists";
import { listeningVisibility } from "./listening-visibility";
import { memoizeByRaw } from "./hot-cache";
import type { Store } from "./poll";

const parseTarget = Schema.decodeUnknownOption(CreditTarget);
const parseSnapshotSync = memoizeByRaw(
  Schema.decodeUnknownSync(Schema.fromJsonString(LikedSnapshot)),
);
const parseSnapshot = (raw: string) =>
  Effect.try({
    try: () => parseSnapshotSync(raw),
    catch: () => new ListeningUnavailable(),
  });
const parseIndexSync = memoizeByRaw(
  Schema.decodeUnknownSync(Schema.fromJsonString(ArtistCreditIndex)),
);
const parseIndex = (raw: string) =>
  Effect.try({
    try: () => parseIndexSync(raw),
    catch: () => new ListeningUnavailable(),
  });
const parseHistory = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({
      ...CreditTrack.mapFields(({ url: _, last: __, ...fields }) => fields).fields,
      uri: Schema.String,
      first: Schema.Int,
      last: Schema.Int,
    }),
  ),
);
const topTracks = 20;
const albumTracks = 100;
type Target = typeof CreditTarget.Type;
type Page = typeof LibraryCreditPage.Type;
type Hidden = typeof ListeningVisibility.Type;

function creditMatcher(
  targets: ReadonlyArray<string>,
  split: ReturnType<typeof creditSplitter>,
  hidden: Hidden,
) {
  return (uri: string, artist: string) => {
    const names = split(uri, artist);
    return (
      names.some((name) => targets.includes(name)) &&
      !names.some((name) => hidden.artists.includes(name))
    );
  };
}

function albumArtists(songs: ReadonlyMap<string, ReadonlyArray<string>>) {
  const counts = new Map<string, number>();
  for (const names of songs.values()) {
    for (const name of new Set(names)) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  const everywhere = [...counts].filter(([, count]) => count === songs.size);
  const chosen = everywhere.length
    ? everywhere
    : [...counts].sort((a, b) => b[1] - a[1]).slice(0, 1);
  return chosen.map(([name]) => name);
}

function aggregate(
  rows: ReturnType<typeof parseHistory>,
  limit: number,
  releases: BandcampReleases,
): Page["history"] {
  const tracks = new Map<string, ReturnType<typeof parseHistory>[number]>();
  for (const row of rows) {
    const track = tracks.get(row.uri);
    tracks.set(
      row.uri,
      track
        ? {
            ...track,
            plays: track.plays + row.plays,
            first: Math.min(track.first, row.first),
            last: Math.max(track.last, row.last),
          }
        : row,
    );
  }
  const ranked = [...tracks.values()].sort((a, b) => {
    const order = b.plays - a.plays;
    if (order || a.uri === b.uri) {
      return order;
    }
    return a.uri < b.uri ? -1 : 1;
  });
  return {
    plays: ranked.reduce((total, track) => total + track.plays, 0),
    first: ranked.length ? Math.min(...ranked.map((track) => track.first)) : null,
    last: ranked.length ? Math.max(...ranked.map((track) => track.last)) : null,
    tracks: ranked.slice(0, limit).map(({ uri, title, artist, album, plays: total, last }) => {
      const url = releases.links.get(uri) ?? listeningLink(uri);
      const track = { title, artist, album, url, plays: total, last };
      const artwork = releases.artwork[uri];
      return artwork === undefined ? track : { ...track, artwork };
    }),
  };
}

function readHistory(
  binding: D1Database,
  target: Target,
  matches: ReturnType<typeof creditMatcher>,
  hidden: Hidden,
) {
  return Effect.tryPromise({
    try: async () => {
      const db = drizzle(binding);
      const owner = db
        .select({ accountId: historySync.accountId })
        .from(historySync)
        .where(eq(historySync.source, "spotify"));
      const raw: unknown = await db
        .select({
          title: sql<string>`min(${plays.title})`.as("credit_title"),
          artist: plays.artist,
          album: plays.album,
          uri: plays.uri,
          plays: sql<number>`count(*)`.as("credit_plays"),
          first: sql<number>`min(${plays.playedAt})`.as("credit_first"),
          last: sql<number>`max(${plays.playedAt})`.as("credit_last"),
        })
        .from(plays)
        .where(
          and(
            eq(plays.accountId, owner),
            target.album === null
              ? or(
                  eq(plays.artist, target.artist),
                  sql`instr(', ' || ${plays.artist} || ', ', ${`, ${target.artist}, `}) > 0`,
                )
              : eq(plays.album, target.album),
            ...notHidden(hidden),
          ),
        )
        .groupBy(plays.uri, plays.artist, plays.album)
        .orderBy(plays.uri, plays.artist, plays.album);
      return parseHistory(raw).filter((row) => matches(row.uri, row.artist));
    },
    catch: () => new ListeningUnavailable(),
  });
}

function rememberedCommaNames(current: Store) {
  return Effect.tryPromise(() => current.get(commaArtistsKey)).pipe(
    Effect.flatMap((raw) =>
      raw === null ? Effect.succeed({ names: [] }) : decodeCommaArtists(raw),
    ),
    Effect.map(({ names }) => names.map(({ name }) => name)),
    Effect.catch(() => Effect.succeed([])),
  );
}

function playedCommaNames(current: Store, hidden: Hidden) {
  return Effect.tryPromise(() => current.get(commaArtistsKey)).pipe(
    Effect.flatMap((raw) =>
      raw === null ? Effect.succeed({ names: [] }) : decodeCommaArtists(raw),
    ),
    Effect.map(({ names }) =>
      names
        .filter(({ tracks }) =>
          tracks.some(
            ({ uri, artist, album }) =>
              !hidden.artists.some((name) => `, ${artist}, `.includes(`, ${name}, `)) &&
              !hiddenListeningTrack({ artist, album, url: listeningLink(uri) }, hidden),
          ),
        )
        .map(({ name }) => name),
    ),
    Effect.catch(() => Effect.succeed([])),
  );
}

export function creditNames(request: Request, current: Store) {
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (request.method !== "GET") {
    return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
  }
  const cached = { ...headers, "Cache-Control": "public, max-age=3600" };
  const read = Effect.fn("Listening.creditNames")(function* () {
    const [hidden, raw] = yield* Effect.all(
      [
        listeningVisibility(current),
        Effect.tryPromise({
          try: () => current.get(artistCreditsKey),
          catch: () => new ListeningUnavailable(),
        }),
      ],
      { concurrency: "unbounded" },
    );
    const index = raw === null ? null : yield* parseIndex(raw);
    const concealed = new Set(hidden.tracks);
    if (hidden.albums.length > 0) {
      const likes = yield* Effect.tryPromise({
        try: () => current.get("spotify:likes:v1"),
        catch: () => new ListeningUnavailable(),
      });
      if (likes === null) {
        return yield* Effect.fail(new ListeningUnavailable());
      }
      for (const track of (yield* parseSnapshot(likes)).tracks) {
        const uri = `spotify:track:${track.trackId}`;
        if (hiddenListeningTrack({ ...track, url: listeningLink(uri) }, hidden)) {
          concealed.add(uri);
        }
      }
    }
    const visible = commaNamesIn(
      index,
      (trackId) =>
        concealed.has(`spotify:track:${trackId}`) ||
        (index?.tracks[trackId]?.some((credit) => hidden.artists.includes(credit.name)) ?? false),
    );
    const played = yield* playedCommaNames(current, hidden);
    const names = [...new Set([...visible, ...played])].sort();
    return Response.json(CreditNames.make({ names }), { headers: cached });
  });
  return read().pipe(
    Effect.catch(() => Effect.succeed(new Response(null, { status: 503, headers }))),
    Effect.runPromise,
  );
}

export function libraryCredit(request: Request, binding: D1Database | undefined, current: Store) {
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (request.method !== "GET") {
    return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
  }
  const url = new URL(request.url);
  const params = url.searchParams;
  const target = parseTarget({
    artist: params.get("artist")?.trim(),
    album: params.get("album")?.trim() ?? null,
  });
  const rawOffset = params.get("offset") ?? "0";
  const offset = Number(rawOffset);
  const expectedRevision = params.get("revision");
  if (
    url.search.length > 6000 ||
    Option.isNone(target) ||
    !/^\d{1,16}$/.test(rawOffset) ||
    !Number.isSafeInteger(offset) ||
    (expectedRevision !== null && !/^[a-f0-9]{64}$/.test(expectedRevision)) ||
    (offset > 0 && expectedRevision === null) ||
    [...params.keys()].some((key) => params.getAll(key).length !== 1)
  ) {
    return new Response(null, { status: 400, headers });
  }
  if (!binding) {
    return new Response(null, { status: 503, headers });
  }
  const selected = target.value;
  const read = Effect.fn("Listening.libraryCredit")(function* () {
    const [hidden, index, remembered] = yield* Effect.all(
      [
        listeningVisibility(current),
        optionalArtistCredits(current),
        selected.album === null ? Effect.succeed([]) : rememberedCommaNames(current),
      ],
      { concurrency: "unbounded" },
    );
    const commaNames = [...commaNamesIn(index, () => false), ...remembered];
    const split = creditSplitter(index, commaNames);
    const targets =
      selected.album === null
        ? [selected.artist]
        : [selected.artist, ...splitSpotifyCredit(selected.artist, commaNames)];
    if (
      targets.some((name) => hidden.artists.includes(name)) ||
      hidden.albums.some(
        (album) => targets.includes(album.artist) && album.album === selected.album,
      )
    ) {
      return new Response(null, { status: 404, headers });
    }
    const raw = yield* Effect.tryPromise({
      try: () => current.get("spotify:likes:v1"),
      catch: () => new ListeningUnavailable(),
    });
    if (raw === null) {
      return yield* Effect.fail(new ListeningUnavailable());
    }
    const snapshot = yield* parseSnapshot(raw);
    if (snapshot.completed <= 0) {
      return yield* Effect.fail(new ListeningUnavailable());
    }
    const matches = creditMatcher(targets, split, hidden);
    const saved = snapshot.tracks
      .filter((track) => {
        const uri = `spotify:track:${track.trackId}`;
        return (
          matches(uri, track.artist) &&
          (selected.album === null || track.album === selected.album) &&
          !hiddenListeningTrack({ ...track, url: listeningLink(uri) }, hidden)
        );
      })
      .sort((a, b) => {
        const order = b.savedAt - a.savedAt;
        if (order || a.trackId === b.trackId) {
          return order;
        }
        return a.trackId < b.trackId ? 1 : -1;
      });
    const tracks = saved.map((track) => withArtistRefs(track, index, hidden));
    const confirmedArtists = distinctArtistRefs(
      tracks.flatMap((track) => track.artistRefs ?? []),
    ).filter((ref) => ref.name === selected.artist);
    const albumIds = new Set(
      tracks.flatMap((track) => (selected.album !== null && track.albumId ? [track.albumId] : [])),
    );
    const confirmedAlbums = Array.from(albumIds, (id) =>
      LibraryAlbumRef.make({ service: "spotify", id }),
    );
    const items = tracks.map(({ trackId, title, artist, album, savedAt, albumId, artistRefs }) => {
      const item: Page["items"][number] = {
        title,
        artist,
        album,
        savedAt,
        url: listeningLink(`spotify:track:${trackId}`),
      };
      const linked = artistRefs ? { ...item, artistRefs } : item;
      if (albumId) {
        return { ...linked, albumRef: LibraryAlbumRef.make({ service: "spotify", id: albumId }) };
      }
      return linked;
    });
    const digest = yield* Effect.tryPromise({
      try: () =>
        crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(JSON.stringify({ ...selected, items })),
        ),
      catch: () => new ListeningUnavailable(),
    });
    const revision = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    if (offset > items.length || (expectedRevision !== null && expectedRevision !== revision)) {
      return new Response(null, { status: 409, headers });
    }
    const rows = yield* readHistory(binding, selected, matches, hidden);
    const releases = yield* bandcampReleases(
      binding,
      rows.map((row) => row.uri),
    );
    const history = aggregate(rows, selected.album === null ? topTracks : albumTracks, releases);
    const songs = new Map(
      [
        ...saved.map((track) => ({ uri: `spotify:track:${track.trackId}`, artist: track.artist })),
        ...rows,
      ].map(({ uri, artist }) => [uri, split(uri, artist)]),
    );
    const end = Math.min(offset + savedPageSize, items.length);
    const page: Page = {
      ...selected,
      confirmedArtists,
      confirmedAlbums,
      history,
      savedTotal: items.length,
      items: items.slice(offset, end),
      revision,
      offset,
      nextOffset: end < items.length ? end : null,
    };
    if (selected.album === null) {
      return Response.json(page, { headers });
    }
    const albumCredits = albumArtists(songs);
    const bandcampUrl = yield* bandcampAlbumUrl(current, binding, {
      title: selected.album,
      artists: [selected.artist, ...albumCredits],
      hidden,
    });
    const album = { ...page, albumCredits };
    return Response.json(bandcampUrl === null ? album : { ...album, bandcampUrl }, { headers });
  });
  return read().pipe(
    Effect.catch(() => Effect.succeed(new Response(null, { status: 503, headers }))),
    Effect.runPromise,
  );
}
