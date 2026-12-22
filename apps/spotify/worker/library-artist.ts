import { Effect, Option, Schema } from "effect";
import { LikedSnapshot } from "../../../packages/spotify-api/liked-metadata";
import { hiddenListeningTrack, listeningLink } from "../../../packages/spotify-api/listening";
import { ListeningUnavailable } from "../../../packages/spotify-api/listening-d1";
import { LibraryAlbumRef, savedPageSize } from "../../../packages/spotify-api/saved-library";
import { ArtistTarget } from "../shared/library-artist";
import type { LibraryArtistPage } from "../shared/library-artist";
import { readArtistCredits, withArtistRefs } from "./library-artists";
import { listeningVisibility } from "./listening-visibility";
import { memoizeByRaw } from "./hot-cache";
import type { Store } from "./poll";

const parseTarget = Schema.decodeUnknownOption(ArtistTarget);
const parseSnapshotSync = memoizeByRaw(
  Schema.decodeUnknownSync(Schema.fromJsonString(LikedSnapshot)),
);
const parseSnapshot = (raw: string) =>
  Effect.try({
    try: () => parseSnapshotSync(raw),
    catch: () => new ListeningUnavailable(),
  });
type Page = typeof LibraryArtistPage.Type;

export function libraryArtist(request: Request, current: Store) {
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
  const read = Effect.fn("Listening.libraryArtist")(function* () {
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
    const index = yield* readArtistCredits(current);
    const tracks = snapshot.tracks
      .filter(
        (track) =>
          !hiddenListeningTrack(
            { ...track, url: listeningLink(`spotify:track:${track.trackId}`) },
            hidden,
          ),
      )
      .sort((a, b) => {
        const order = b.savedAt - a.savedAt;
        if (order || a.trackId === b.trackId) {
          return order;
        }
        return a.trackId < b.trackId ? 1 : -1;
      })
      .map((track) => withArtistRefs(track, index, hidden))
      .filter((track) => track.artistRefs?.some((ref) => ref.id === selected.id));
    const name = tracks[0]?.artistRefs?.find((ref) => ref.id === selected.id)?.name;
    if (name === undefined) {
      return new Response(null, { status: 404, headers });
    }
    if (offset > tracks.length) {
      return new Response(null, { status: 409, headers });
    }
    const albums = new Map<string, Page["albums"][number]>();
    const collaborators = new Map<string, Page["collaborators"][number]>();
    for (const track of tracks) {
      if (track.albumId) {
        const album = albums.get(track.albumId);
        albums.set(track.albumId, {
          ref: LibraryAlbumRef.make({ service: "spotify", id: track.albumId }),
          title: album?.title || track.album,
          savedSongs: (album?.savedSongs ?? 0) + 1,
        });
      }
      for (const ref of track.artistRefs ?? []) {
        if (ref.id !== selected.id) {
          const collaborator = collaborators.get(ref.id);
          collaborators.set(ref.id, {
            ref: collaborator?.ref ?? ref,
            savedSongs: (collaborator?.savedSongs ?? 0) + 1,
          });
        }
      }
    }
    if ([...albums.values()].some((album) => album.title.length === 0)) {
      return yield* Effect.fail(new ListeningUnavailable());
    }
    const albumGroups = [...albums.values()];
    const collaboratorGroups = [...collaborators.values()].sort((a, b) => {
      const count = b.savedSongs - a.savedSongs;
      if (count) {
        return count;
      }
      if (a.ref.name !== b.ref.name) {
        return a.ref.name < b.ref.name ? -1 : 1;
      }
      if (a.ref.id === b.ref.id) {
        return 0;
      }
      return a.ref.id < b.ref.id ? -1 : 1;
    });
    const items = tracks.map(({ trackId, title, artist, album, savedAt, albumId, artistRefs }) => {
      const item: Page["items"][number] = {
        title,
        artist,
        album,
        savedAt,
        url: listeningLink(`spotify:track:${trackId}`),
        artistRefs: artistRefs ?? [],
      };
      if (albumId) {
        return { ...item, albumRef: LibraryAlbumRef.make({ service: "spotify", id: albumId }) };
      }
      return item;
    });
    const profile = {
      ...selected,
      name,
      url: `https://open.spotify.com/artist/${selected.id}`,
      totalSongs: tracks.length,
      albums: albumGroups,
      collaborators: collaboratorGroups,
    };
    const digest = yield* Effect.tryPromise({
      try: () =>
        crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(JSON.stringify({ ...profile, items })),
        ),
      catch: () => new ListeningUnavailable(),
    });
    const revision = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    if (expectedRevision !== null && expectedRevision !== revision) {
      return new Response(null, { status: 409, headers });
    }
    const end = Math.min(offset + savedPageSize, tracks.length);
    const page: Page = {
      ...profile,
      items: items.slice(offset, end),
      revision,
      offset,
      nextOffset: end < tracks.length ? end : null,
    };
    return Response.json(page, { headers });
  });
  return read().pipe(
    Effect.catch(() => Effect.succeed(new Response(null, { status: 503, headers }))),
    Effect.runPromise,
  );
}
