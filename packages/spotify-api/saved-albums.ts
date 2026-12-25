import { Schema } from "effect";
import { ArtistCredit } from "./artist-credits";
import { SavedTrack } from "./saved-library";
import type { Store } from "./token-store";

export const savedAlbumsKey = "spotify:albums:v1";
const discoveryKey = `${savedAlbumsKey}:discovery`;

const SpotifyId = SavedTrack.fields.trackId;
const SavedAt = SavedTrack.fields.savedAt;
const NonNegativeInt = Schema.Int.pipe(Schema.check(Schema.isGreaterThanOrEqualTo(0)));

export const SavedAlbum = Schema.Struct({
  albumId: SpotifyId,
  title: Schema.String,
  artist: Schema.String,
  artists: Schema.NonEmptyArray(ArtistCredit),
  totalTracks: Schema.NullOr(NonNegativeInt),
  image: Schema.NullOr(Schema.String),
  savedAt: SavedAt,
});
export type SavedAlbum = typeof SavedAlbum.Type;

export const SavedAlbumsSnapshot = Schema.Struct({
  checked: Schema.Int,
  completed: Schema.Int,
  albums: Schema.Array(SavedAlbum),
});
export type SavedAlbumsSnapshot = typeof SavedAlbumsSnapshot.Type;

export const savedAlbumsPage = Schema.Struct({
  total: NonNegativeInt,
  offset: NonNegativeInt,
  next: Schema.NullOr(Schema.String),
  items: Schema.Array(
    Schema.Struct({
      added_at: Schema.String,
      album: Schema.Struct({
        id: SpotifyId,
        name: Schema.String,
        total_tracks: Schema.optionalKey(Schema.NullOr(NonNegativeInt)),
        artists: Schema.NonEmptyArray(
          Schema.Struct({
            id: SpotifyId,
            name: Schema.String.check(Schema.isPattern(/\S/)),
          }),
        ),
        images: Schema.optionalKey(Schema.Array(Schema.Struct({ url: Schema.String }))),
      }),
    }),
  ),
});
export type SavedAlbumsPage = typeof savedAlbumsPage.Type;

const Anchor = Schema.Struct({ albumId: SpotifyId, savedAt: SavedAt });
const Discovery = Schema.Struct({
  mode: Schema.Literals(["full", "incremental"]),
  anchors: Schema.Array(Anchor),
  highWaterSavedAt: Schema.Int,
  head: Schema.String,
  offset: NonNegativeInt,
  total: NonNegativeInt,
  collected: Schema.optionalKey(Schema.Array(SavedAlbum)),
});
type Discovery = typeof Discovery.Type;

const parseSnapshot = Schema.decodeUnknownSync(Schema.fromJsonString(SavedAlbumsSnapshot));
const parseDiscovery = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.NullOr(Discovery)));
const parsePage = Schema.decodeUnknownSync(savedAlbumsPage);

function order(a: SavedAlbum, b: SavedAlbum) {
  return b.savedAt - a.savedAt || b.albumId.localeCompare(a.albumId);
}

function projectPage(input: SavedAlbumsPage, offset: number, total?: number) {
  const page = parsePage(input);
  if (
    (total !== undefined && page.total !== total) ||
    page.offset !== offset ||
    offset > page.total ||
    page.items.length !== Math.min(50, page.total - offset) ||
    Boolean(page.next) !== offset + page.items.length < page.total
  ) {
    throw new Error("Incomplete Spotify saved albums page");
  }
  if (new Set(page.items.map((item) => item.album.id)).size !== page.items.length) {
    throw new Error("Duplicate Spotify saved albums page IDs");
  }
  return {
    total: page.total,
    albums: page.items.map(({ added_at, album }) => {
      const [first, ...rest] = album.artists;
      const artists: [typeof ArtistCredit.Type, ...Array<typeof ArtistCredit.Type>] = [
        { id: first.id, name: first.name },
        ...rest.map(({ id, name }) => ({ id, name })),
      ];
      const image = album.images?.[1]?.url ?? album.images?.[0]?.url ?? null;
      return SavedAlbum.make({
        albumId: album.id,
        title: album.name,
        artist: artists.map((artist) => artist.name).join(", "),
        artists,
        totalTracks: album.total_tracks ?? null,
        image,
        savedAt: Date.parse(added_at),
      });
    }),
  };
}

export async function syncSavedAlbums(
  store: Store,
  now: number,
  read: (offset: number) => Promise<SavedAlbumsPage>,
): Promise<"polled" | "staged" | "published" | undefined> {
  const raw = await store.get(savedAlbumsKey);
  const live = raw ? parseSnapshot(raw) : { checked: 0, completed: 0, albums: [] };
  if (now <= live.checked) {
    return;
  }
  const saved = await store.get(discoveryKey);
  const pending = saved ? parseDiscovery(saved) : null;
  const head = projectPage(await read(0), 0);
  const fingerprint = JSON.stringify(head.albums.map(({ albumId, savedAt }) => [albumId, savedAt]));
  const needFull =
    live.completed <= 0 ||
    head.total < live.albums.length ||
    now - live.completed >= 7 * 86_400_000;
  const anchors =
    pending?.anchors ??
    [...live.albums]
      .sort(order)
      .slice(0, 50)
      .map(({ albumId, savedAt }) => ({ albumId, savedAt }));
  const boundary = new Map(
    (pending?.anchors ?? live.albums).map((album) => [album.albumId, album.savedAt]),
  );
  const highWaterSavedAt = pending?.highWaterSavedAt ?? anchors[0]?.savedAt ?? -1;

  const initial: Discovery = needFull
    ? {
        mode: "full",
        anchors,
        highWaterSavedAt,
        head: fingerprint,
        offset: head.albums.length,
        total: head.total,
        collected: head.albums,
      }
    : {
        mode: "incremental",
        anchors,
        highWaterSavedAt,
        head: fingerprint,
        offset: head.albums.length,
        total: head.total,
      };
  let state: Discovery =
    pending?.head === fingerprint && pending.total === head.total ? pending : initial;

  if (state.mode === "full") {
    const collected = new Map((state.collected ?? head.albums).map((a) => [a.albumId, a]));
    let offset = state.offset;
    for (let i = 0; i < 2 && offset < state.total; i++) {
      const page = projectPage(await read(offset), offset, state.total);
      for (const album of page.albums) {
        collected.set(album.albumId, album);
      }
      offset += page.albums.length;
    }
    const albums = [...collected.values()].sort(order);
    if (offset >= state.total) {
      await store.put(savedAlbumsKey, JSON.stringify({ checked: now, completed: now, albums }));
      await store.put(discoveryKey, JSON.stringify(null));
      return "published";
    }
    const nextState: Discovery = {
      mode: "full",
      anchors: state.anchors,
      highWaterSavedAt: state.highWaterSavedAt,
      head: state.head,
      offset,
      total: state.total,
      collected: albums,
    };
    await store.put(
      savedAlbumsKey,
      JSON.stringify({
        checked: now,
        completed: live.completed,
        albums: [
          ...new Map([
            ...live.albums.map((a) => [a.albumId, a] as const),
            ...albums.map((a) => [a.albumId, a] as const),
          ]).values(),
        ].sort(order),
      }),
    );
    await store.put(discoveryKey, JSON.stringify(nextState));
    return "staged";
  }

  const merged = new Map(live.albums.map((album) => [album.albumId, album]));
  const known = new Map(live.albums.map((album) => [album.albumId, album.savedAt]));
  const anchored = (albums: ReadonlyArray<SavedAlbum>) =>
    albums.some(
      (album) =>
        boundary.get(album.albumId) === album.savedAt ||
        (album.savedAt < highWaterSavedAt && known.get(album.albumId) === album.savedAt),
    );
  const persist = async (albums: ReadonlyArray<SavedAlbum>, done: boolean) => {
    for (const album of albums) {
      merged.set(album.albumId, album);
    }
    await store.put(
      savedAlbumsKey,
      JSON.stringify({
        checked: now,
        completed: live.completed,
        albums: [...merged.values()].sort(order),
      }),
    );
    await store.put(discoveryKey, JSON.stringify(done ? null : state));
  };

  let done = anchored(head.albums) || state.offset >= state.total;
  await persist(head.albums, done);
  for (let i = 0; i < 2 && !done; i++) {
    const page = projectPage(await read(state.offset), state.offset, state.total);
    state = {
      mode: state.mode,
      anchors: state.anchors,
      highWaterSavedAt: state.highWaterSavedAt,
      head: state.head,
      offset: state.offset + page.albums.length,
      total: state.total,
    };
    done = anchored(page.albums) || state.offset >= state.total;
    await persist(page.albums, done);
  }
  return done ? "polled" : "staged";
}
