import { Schema } from "effect";

export const playedAlbumsKey = "bandcamp:played-albums:v1";

export const PlayedAlbums = Schema.Struct({
  albums: Schema.Record(
    Schema.String,
    Schema.Struct({ title: Schema.String, artist: Schema.String }),
  ),
});
