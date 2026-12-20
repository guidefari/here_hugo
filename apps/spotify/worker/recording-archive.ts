import { Schema } from "effect";
import type { Atlas } from "../shared/atlas";
import { liveFrom } from "../shared/atlas";

export const SpotifyId = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9]{22}$/));
const History = Schema.Struct({
  title: Schema.String,
  artist: Schema.String,
  album: Schema.String,
  events: Schema.Array(Schema.Tuple([Schema.Int, Schema.NullOr(Schema.Int)])),
});
export const ArchiveItem = Schema.Struct({
  history: Schema.Array(History),
  playlists: Schema.Array(SpotifyId),
});
export const bucket = (id: string) => `recordings:v1:${id.slice(-1)}`;

type Segment = {
  title: string;
  artist: string;
  album: string;
  events: Array<readonly [number, number | null]>;
};
export function archiveBuilder() {
  const items = new Map<string, { history: Array<Segment>; playlists: Set<string> }>();
  function item(id: string) {
    const existing = items.get(id);
    if (existing) {
      return existing;
    }
    const created = { history: Array<Segment>(), playlists: new Set<string>() };
    items.set(id, created);
    return created;
  }
  function year(data: Atlas) {
    const tracks = data.tracks.map(([uri, title, artist, album]) => {
      const id = uri.match(/^spotify:track:([A-Za-z0-9]{22})$/)?.[1];
      if (!id) {
        return null;
      }
      const history = item(id).history;
      const existing = history.find(
        (h) => h.artist === artist && h.album === album && h.title === title,
      );
      if (existing) {
        return existing;
      }
      const segment: Segment = { title, artist, album, events: [] };
      history.push(segment);
      return segment;
    });
    for (const [at, index, ms] of data.rows) {
      if (at >= liveFrom || index >= tracks.length || index < 0) {
        throw new Error("Invalid archive partition");
      }
      tracks[index]?.events.push([at, ms]);
    }
  }
  function playlist(id: string, track: string) {
    item(track).playlists.add(id);
  }
  function build() {
    const parts = new Map<string, Record<string, typeof ArchiveItem.Type>>();
    for (const suffix of "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ") {
      parts.set(bucket(suffix), {});
    }
    for (const [id, { history, playlists }] of items) {
      const part = parts.get(bucket(id));
      if (!part) {
        throw new Error("Invalid recording identifier");
      }
      part[id] = ArchiveItem.make({ history, playlists: [...playlists] });
    }
    return parts;
  }
  return { year, playlist, build };
}
