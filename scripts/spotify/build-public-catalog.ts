import { Schema } from "effect";

const Entry = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  description: Schema.String,
  owner: Schema.String,
  own: Schema.Boolean,
  artwork: Schema.NullOr(Schema.String),
  tracks: Schema.Number,
  url: Schema.String,
});
const Source = Schema.Struct({ capturedAt: Schema.String, playlists: Schema.Array(Entry) });
const Tag = Schema.Struct({
  id: Schema.String,
  genre: Schema.optionalKey(Schema.String),
  mood: Schema.optionalKey(Schema.String),
  model: Schema.String,
});
const source = Schema.decodeUnknownSync(Source)(
  await Bun.file(".cache/music-public-source.json").json(),
);
const tags = Schema.decodeUnknownSync(Schema.Array(Tag))(
  await Bun.file(".cache/music-tags.json").json(),
);
const byId = new Map(tags.map((tag) => [tag.id, tag]));
if (
  byId.size !== source.playlists.length ||
  new Set(source.playlists.map((p) => p.id)).size !== source.playlists.length
) {
  throw new Error("Incomplete or duplicate classification");
}
const playlists = source.playlists.map((p) => {
  const tag = byId.get(p.id);
  if (!tag) {
    throw new Error("Missing classification");
  }
  return {
    ...p,
    genre: tag.genre,
    mood: tag.mood,
  };
});
await Bun.write(
  "apps/spotify/src/playlist-catalog.json",
  JSON.stringify(
    {
      capturedAt: source.capturedAt,
      model: "jev-1.14.0",
      playlists,
    },
    null,
    2,
  ) + "\n",
);
console.log(
  `${playlists.length} public playlists; ${tags.filter((t) => t.genre || t.mood).length} tagged`,
);
