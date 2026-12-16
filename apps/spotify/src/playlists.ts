import { Schema } from "effect";

export const genreNames = {
  ambient: "Ambient",
  electronic: "Electronica",
  house: "House",
  techno: "Techno",
  bass: "Bass & DnB",
  dub: "Dub & reggae",
  jazz: "Jazz",
  hiphop: "Hip-hop",
  soul: "Soul & R&B",
  rock: "Rock & indie",
  classical: "Classical",
  global: "Global sounds",
  pop: "Pop & disco",
};
export const moodNames = {
  focus: "Focus",
  unwind: "Unwind",
  energy: "Energy",
  dance: "Dance",
  reflective: "Reflective",
  uplift: "Uplifting",
  night: "Late night",
};
const genre = Schema.Literals(Object.keys(genreNames));
const mood = Schema.Literals(Object.keys(moodNames));
export function tagName(axis: "genre" | "mood", key: string) {
  const names: Readonly<Record<string, string>> = axis === "genre" ? genreNames : moodNames;
  return names[key];
}
export const Playlist = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  description: Schema.String,
  owner: Schema.String,
  own: Schema.Boolean,
  artwork: Schema.NullOr(Schema.String),
  tracks: Schema.Number,
  url: Schema.String,
  genre: Schema.optionalKey(genre),
  mood: Schema.optionalKey(mood),
});
export const Catalogue = Schema.Struct({
  capturedAt: Schema.String,
  model: Schema.String,
  playlists: Schema.Array(Playlist),
  revision: Schema.optionalKey(Schema.Int),
  hidden: Schema.optionalKey(Schema.Array(Schema.String)),
});
export const CataloguePage = Schema.Struct({
  ...Catalogue.fields,
  total: Schema.Number,
  matched: Schema.Number,
  nextCursor: Schema.NullOr(Schema.String),
  editable: Schema.Boolean,
  token: Schema.optionalKey(Schema.String),
  dirty: Schema.Boolean,
  genres: Schema.Record(Schema.String, Schema.Number),
  moods: Schema.Record(Schema.String, Schema.Number),
  featured: Schema.NullOr(Playlist),
});
export const CatalogueEdit = Schema.Struct({
  revision: Schema.Int,
  hidden: Schema.Array(Schema.String),
  dirty: Schema.Boolean,
});
export const PublicFilter = Schema.Struct({
  q: Schema.String,
  genre: Schema.String,
  mood: Schema.String,
  owner: Schema.Literals(["all", "mine", "followed"]),
  limit: Schema.Number,
});
export const publicInitial: typeof PublicFilter.Type = {
  q: "",
  genre: "",
  mood: "",
  owner: "all",
  limit: 48,
};
export function featured(catalogue: typeof CataloguePage.Type | null) {
  if (catalogue?.featured && !catalogue.hidden?.includes(catalogue.featured.id)) {
    return catalogue.featured;
  }
  return catalogue?.playlists.find((p) => p.own && !catalogue.hidden?.includes(p.id));
}
export function selectPlaylists(
  items: ReadonlyArray<typeof Playlist.Type>,
  filter: typeof PublicFilter.Type,
) {
  const query = filter.q.trim().toLocaleLowerCase();
  return items.filter(
    (p) =>
      (!query || `${p.title} ${p.description} ${p.owner}`.toLocaleLowerCase().includes(query)) &&
      (!filter.genre || (filter.genre === "untagged" ? !p.genre : p.genre === filter.genre)) &&
      (!filter.mood || (filter.mood === "untagged" ? !p.mood : p.mood === filter.mood)) &&
      (filter.owner === "all" ||
        (filter.owner === "mine" && p.own) ||
        (filter.owner === "followed" && !p.own)),
  );
}
