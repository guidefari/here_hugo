import type { D1Database } from "@cloudflare/workers-types";
import { Effect, Option, Schema } from "effect";
import { LikedSnapshot } from "../../../packages/spotify-api/liked-metadata";
import { hiddenListeningTrack, listeningLink } from "../../../packages/spotify-api/listening";
import { ListeningUnavailable } from "../../../packages/spotify-api/listening-d1";
import { savedPageSize } from "../../../packages/spotify-api/saved-library";
import { AlbumTarget } from "../shared/library-album";
import type { LibraryAlbumPage } from "../shared/library-album";
import { bandcampAlbumUrl } from "./bandcamp-albums";
import { listeningVisibility } from "./listening-visibility";
import type { Store } from "./poll";
import { distinctArtistRefs, optionalArtistCredits, withArtistRefs } from "./library-artists";
import { memoizeByRaw } from "./hot-cache";

const parseTarget = Schema.decodeUnknownOption(AlbumTarget);
const parseSnapshotSync = memoizeByRaw(
  Schema.decodeUnknownSync(Schema.fromJsonString(LikedSnapshot)),
);
const parseSnapshot = (raw: string) =>
  Effect.try({
    try: () => parseSnapshotSync(raw),
    catch: () => new ListeningUnavailable(),
  });

export function libraryAlbum(request: Request, current: Store, binding?: D1Database) {
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (request.method !== "GET") {
    return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
  }
  const url = new URL(request.url);
  const params = url.searchParams;
  const target = parseTarget({ service: params.get("service"), id: params.get("id") });
  const rawOffset = params.get("offset") ?? "0";
  const offset = Number(rawOffset);
  const expectedRevision = params.get("revision");
  if (
    url.search.length > 256 ||
    Option.isNone(target) ||
    !/^\d{1,16}$/.test(rawOffset) ||
    !Number.isSafeInteger(offset) ||
    (expectedRevision !== null && !/^[a-f0-9]{64}$/.test(expectedRevision)) ||
    (offset > 0 && expectedRevision === null) ||
    [...params.keys()].some((key) => params.getAll(key).length !== 1)
  ) {
    return new Response(null, { status: 400, headers });
  }
  const selected = target.value;
  const read = Effect.fn("Listening.libraryAlbum")(function* () {
    const hidden = yield* listeningVisibility(current);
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
    const tracks = snapshot.tracks
      .filter(
        (track) =>
          !hiddenListeningTrack(
            { ...track, url: listeningLink(`spotify:track:${track.trackId}`) },
            hidden,
          ) && track.albumId === selected.id,
      )
      .sort((a, b) => {
        const order = b.savedAt - a.savedAt;
        if (order || a.trackId === b.trackId) {
          return order;
        }
        return a.trackId < b.trackId ? 1 : -1;
      });
    const first = tracks[0];
    if (!first) {
      return new Response(null, { status: 404, headers });
    }
    const title = tracks.find((track) => track.album.length > 0)?.album;
    if (title === undefined) {
      return yield* Effect.fail(new ListeningUnavailable());
    }
    if (offset > tracks.length) {
      return new Response(null, { status: 409, headers });
    }
    const index = yield* optionalArtistCredits(current);
    const publicTracks = tracks.map(({ trackId, title, artist, album, savedAt }) =>
      withArtistRefs({ trackId, title, artist, album, savedAt }, index, hidden),
    );
    const artistRefs = distinctArtistRefs(publicTracks.flatMap((track) => track.artistRefs ?? []));
    const digest = yield* Effect.tryPromise({
      try: () =>
        crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(publicTracks))),
      catch: () => new ListeningUnavailable(),
    });
    const revision = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    if (expectedRevision !== null && expectedRevision !== revision) {
      return new Response(null, { status: 409, headers });
    }
    const end = Math.min(offset + savedPageSize, tracks.length);
    const credits = [...new Set(tracks.map((track) => track.artist))];
    const bandcampUrl = yield* bandcampAlbumUrl(current, binding, {
      title,
      artists: credits,
      hidden,
    });
    const page: typeof LibraryAlbumPage.Type = {
      ...selected,
      title,
      credits,
      url: `https://open.spotify.com/album/${selected.id}`,
      image: null,
      revision,
      total: tracks.length,
      offset,
      items: publicTracks.slice(offset, end).map((track) => {
        const { title, artist, album, savedAt, trackId } = track;
        const item = {
          title,
          artist,
          album,
          savedAt,
          url: listeningLink(`spotify:track:${trackId}`),
          albumRef: selected,
        };
        if (track.artistRefs) {
          return { ...item, artistRefs: track.artistRefs };
        }
        return item;
      }),
      nextOffset: end < tracks.length ? end : null,
    };
    const linked = bandcampUrl === null ? page : { ...page, bandcampUrl };
    return Response.json(artistRefs.length > 0 ? { ...linked, artistRefs } : linked, { headers });
  });
  return read().pipe(
    Effect.catch(() => Effect.succeed(new Response(null, { status: 503, headers }))),
    Effect.runPromise,
  );
}
