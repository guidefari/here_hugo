import { Database } from "bun:sqlite";
import { Schema } from "effect";
import { join } from "node:path";

const Playlist = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  description: Schema.String,
  public: Schema.NullOr(Schema.Boolean),
  owner: Schema.Struct({ id: Schema.String, display_name: Schema.NullOr(Schema.String) }),
  images: Schema.NullOr(Schema.Array(Schema.Struct({ url: Schema.String }))),
  tracks: Schema.optionalKey(Schema.Struct({ total: Schema.Number })),
  items: Schema.optionalKey(Schema.Struct({ total: Schema.Number })),
});
const Page = Schema.Struct({ items: Schema.Array(Playlist) });
const db = new Database(
  join(process.env.HOME ?? "", ".local/share/spotify-guidefari/supplement/supplement.sqlite"),
  { readonly: true },
);
const pages = Schema.decodeUnknownSync(
  Schema.Array(Schema.Struct({ response_json: Schema.String })),
)(
  db
    .query("SELECT response_json FROM spotify_api_pages WHERE resource='playlists' ORDER BY offset")
    .all(),
);
const unique = new Map(
  pages
    .flatMap((p) => Schema.decodeUnknownSync(Schema.fromJsonString(Page))(p.response_json).items)
    .map((p) => [p.id, p]),
);
const clean = (s: string) =>
  s
    .replaceAll(/<[^>]*>/g, " ")
    .replaceAll("&amp;", "&")
    .replaceAll(/\s+/g, " ")
    .trim();
const playlists = [...unique.values()].flatMap((p) => {
  if (p.public !== true) {
    return [];
  }
  const samples = Schema.decodeUnknownSync(
    Schema.Array(Schema.Struct({ name: Schema.String, subtitle: Schema.NullOr(Schema.String) })),
  )(
    db
      .query(
        "SELECT m.name,m.subtitle FROM playlist_items p JOIN media_items m ON m.uri=p.item_uri WHERE p.playlist_id=? ORDER BY p.position LIMIT 6",
      )
      .all(`spotify:playlist:${p.id}`),
  );
  return [
    {
      id: p.id,
      title: clean(p.name),
      description: clean(p.description).slice(0, 600),
      owner: p.owner.display_name ?? p.owner.id,
      own: p.owner.display_name === "Guide Fari",
      artwork: p.images?.[0]?.url ?? null,
      tracks: p.tracks?.total ?? p.items?.total ?? 0,
      url: `https://open.spotify.com/playlist/${p.id}`,
      samples: samples.map((s) => `${s.name} / ${s.subtitle ?? ""}`),
    },
  ];
});
const capture = Schema.decodeUnknownSync(Schema.Struct({ capturedAt: Schema.String }))(
  db
    .query("SELECT MAX(fetched_at) capturedAt FROM spotify_api_pages WHERE resource='playlists'")
    .get(),
);
process.stdout.write(JSON.stringify({ capturedAt: capture.capturedAt, playlists }) + "\n");
db.close();
