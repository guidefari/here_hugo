import { Schema } from "effect";
import { listeningLink, hiddenListeningTrack } from "../../../packages/spotify-api/listening";
import type { ListeningVisibility } from "../../../packages/spotify-api/listening";
import type { Snapshot } from "./apple-snapshot";
import type { completedLikes } from "../../../packages/spotify-api/liked-songs";
import { SpotifyId } from "./recording-archive";

export const directoryKey = "recordings:directory:v1";
const Edition = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  artist: Schema.String,
  album: Schema.String,
  url: Schema.String,
  image: Schema.NullOr(Schema.String),
});
export type Edition = typeof Edition.Type;
const Directory = Schema.Struct({
  durations: Schema.Record(Schema.String, Schema.Int),
  groups: Schema.Array(Schema.Array(Edition)),
});
export const decodeDirectory = Schema.decodeUnknownSync(Schema.fromJsonString(Directory));
type Apple = (typeof Snapshot.Type)["items"][number];
type Spotify = NonNullable<Awaited<ReturnType<typeof completedLikes>>>["tracks"][number];
export function spotifyEdition(
  trackId: string,
  { title, artist, album }: Pick<Spotify, "title" | "artist" | "album">,
): Edition {
  return {
    id: SpotifyId.make(trackId),
    url: `https://open.spotify.com/track/${trackId}`,
    title,
    artist,
    album,
    image: null,
  };
}
export function appleEdition({
  title,
  artist,
  album,
  url,
  image,
}: Pick<Apple, "title" | "artist" | "album" | "url" | "image">): Edition | null {
  const id = url?.match(/^https:\/\/music\.apple\.com\/[a-z]{2}\/song\/([1-9]\d*)$/)?.[1];
  return id && url ? { id: `apple:${id}`, url, title, artist, album, image } : null;
}
export function visible(edition: Edition, hidden: typeof ListeningVisibility.Type) {
  const numeric = edition.id.slice(6);
  const removed =
    edition.id.startsWith("apple:") &&
    hidden.tracks.some(
      (key) =>
        key === `apple:song:${numeric}` ||
        key.match(/^https:\/\/music\.apple\.com\/(?:[a-z]{2}\/)?song\/(\d+)$/)?.[1] === numeric,
    );
  return !removed && !hidden.tracks.includes(edition.url) && !hiddenListeningTrack(edition, hidden);
}

export function directory(
  spotify: ReadonlyArray<Spotify>,
  apple: ReadonlyArray<Apple>,
  index: { links: Record<string, ReadonlyArray<string>>; durations: Record<string, number> },
) {
  const groups = new Map<string, Map<string, Edition>>();
  const codes = new Map<string, Set<string>>();
  const songs = new Map<string, Edition>();
  for (const song of apple) {
    const edition = appleEdition(song);
    if (!edition || !song.isrc) {
      continue;
    }
    const seen = codes.get(edition.id) ?? new Set<string>();
    codes.set(edition.id, seen.add(song.isrc.trim().toUpperCase().replaceAll("-", "")));
    songs.set(edition.url, edition);
  }
  for (const track of spotify) {
    const uri = `spotify:track:${track.trackId}`;
    const links = index.links[uri];
    if (!links || !track.isrc || !listeningLink(uri)) {
      continue;
    }
    const code = track.isrc.trim().toUpperCase().replaceAll("-", "");
    const group = groups.get(code) ?? new Map<string, Edition>();
    group.set(track.trackId, spotifyEdition(track.trackId, track));
    for (const link of links) {
      const edition = songs.get(link);
      const seen = edition && codes.get(edition.id);
      if (edition && seen?.size === 1 && seen.has(code)) {
        group.set(edition.id, edition);
      }
    }
    groups.set(code, group);
  }
  const verified = Array.from(groups.values(), (group) => [...group.values()]).filter((group) =>
    group.some((e) => e.id.startsWith("apple:")),
  );
  return Directory.make({ durations: index.durations, groups: verified });
}
