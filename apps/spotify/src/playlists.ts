import { Schema } from "effect";
import { Sound, canonicalSound, soundId } from "../../../packages/spotify-api/playlist-enrichment";
import { terms } from "./music-taxonomy";
import { TagState } from "../../../packages/spotify-api/library-tags";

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
  sounds: Schema.optionalKey(Schema.Array(Sound)),
  tagStatus: Schema.optionalKey(Schema.String),
  tags: Schema.optionalKey(TagState),
});
export const Catalogue = Schema.Struct({
  capturedAt: Schema.String,
  model: Schema.String,
  playlists: Schema.Array(Playlist),
  revision: Schema.optionalKey(Schema.Int),
  hidden: Schema.optionalKey(Schema.Array(Schema.String)),
  enrichmentVersion: Schema.optionalKey(Schema.String),
  attribution: Schema.optionalKey(Schema.String),
  license: Schema.optionalKey(
    Schema.String.check(Schema.isPattern(/^https:\/\/creativecommons\.org\//)),
  ),
  tagRevision: Schema.optionalKey(Schema.String),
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
  genreLabels: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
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
      (!query ||
        `${p.title} ${p.description} ${p.owner} ${p.tags?.overridden ? "" : (p.sounds?.map((s) => s.label).join(" ") ?? "")} ${p.tags?.assignment?.broad.join(" ") ?? ""} ${p.tags?.assignment?.sounds.join(" ") ?? ""}`
          .toLocaleLowerCase()
          .includes(query)) &&
      (!filter.genre ||
        (filter.genre === "untagged" ? genreIds(p).size === 0 : genreIds(p).has(filter.genre))) &&
      (!filter.mood || (filter.mood === "untagged" ? !p.mood : p.mood === filter.mood)) &&
      (filter.owner === "all" ||
        (filter.owner === "mine" && p.own) ||
        (filter.owner === "followed" && !p.own)),
  );
}
const termMap = new Map(terms.map((term) => [term.id, term]));
const legacyRoots = new Map<string, string>([
  ["hip-hop", "hiphop"],
  ["experimental-electronic", "electronic"],
  ["drum-and-bass", "bass"],
  ["reggae", "dub"],
  ["rnb", "soul"],
]);
export function genreIds(p: typeof Playlist.Type): ReadonlySet<string> {
  const ids = new Set<string>();
  if (p.tags?.overridden && p.tags.assignment) {
    for (const name of [...p.tags.assignment.broad, ...p.tags.assignment.sounds]) {
      const id = canonicalSound(name)?.id ?? soundId(name);
      ids.add(id);
      const visit = (key: string) => {
        for (const parent of termMap.get(key)?.parents ?? []) {
          if (!ids.has(parent)) {
            ids.add(parent);
            visit(parent);
          }
        }
      };
      visit(id);
    }
    return ids;
  }
  if (p.genre) {
    ids.add(p.genre);
    if (p.genre === "hiphop") {
      ids.add("hip-hop");
    }
  }
  const add = (id: string) => {
    if (ids.has(id)) {
      return;
    }
    ids.add(id);
    const legacy = legacyRoots.get(id);
    if (legacy) {
      ids.add(legacy);
    }
    for (const parent of termMap.get(id)?.parents ?? []) {
      add(parent);
    }
  };
  for (const sound of p.sounds ?? []) {
    add(sound.id);
  }
  return ids;
}
