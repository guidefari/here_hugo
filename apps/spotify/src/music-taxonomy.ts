import { Schema } from "effect";

export const taxonomyVersion = 3;
export const Facet = Schema.Literals(["sound", "scene", "mood", "activity", "purpose"]);
type Facet = typeof Facet.Type;
interface Term {
  readonly id: string;
  readonly label: string;
  readonly facet: Facet;
  readonly parents: ReadonlyArray<string>;
}
const term = (
  facet: Facet,
  id: string,
  label: string,
  parents: ReadonlyArray<string> = [],
): Term => ({ facet, id, label, parents });

export const terms = [
  term("sound", "house", "House"),
  term("sound", "deep-house", "Deep house", ["house"]),
  term("sound", "afro-house", "Afro house", ["house"]),
  term("sound", "broken-beat", "Broken beat"),
  term("sound", "bass-house", "Bass house", ["house"]),
  term("sound", "acid-house", "Acid house", ["house"]),
  term("sound", "south-african-deep-house", "South African deep house", ["deep-house"]),
  term("sound", "lo-fi-house", "Lo-fi house", ["house"]),
  term("sound", "minimal-house", "Minimal house", ["house"]),
  term("sound", "microhouse", "Microhouse", ["house"]),
  term("sound", "soulful-house", "Soulful house", ["house"]),
  term("sound", "techno", "Techno"),
  term("sound", "dub-techno", "Dub techno", ["techno"]),
  term("sound", "ambient-techno", "Ambient techno", ["techno"]),
  term("sound", "minimal-techno", "Minimal techno", ["techno"]),
  term("sound", "uk-techno", "UK techno", ["techno"]),
  term("sound", "uk-garage", "UK garage"),
  term("sound", "2-step", "2-step", ["uk-garage"]),
  term("sound", "dubstep", "Dubstep"),
  term("sound", "electro", "Electro"),
  term("sound", "jungle", "Jungle"),
  term("sound", "drum-and-bass", "Drum and bass"),
  term("sound", "liquid-dnb", "Liquid DnB", ["drum-and-bass"]),
  term("sound", "minimal-dnb", "Minimal DnB", ["drum-and-bass"]),
  term("sound", "microfunk", "Microfunk", ["minimal-dnb"]),
  term("sound", "halftime-dnb", "Halftime DnB", ["drum-and-bass"]),
  term("sound", "footwork", "Footwork"),
  term("sound", "experimental-electronic", "Experimental electronic"),
  term("sound", "idm", "IDM", ["experimental-electronic"]),
  term("sound", "braindance", "Braindance", ["experimental-electronic"]),
  term("sound", "glitch", "Glitch", ["experimental-electronic"]),
  term("sound", "microsound", "Microsound", ["experimental-electronic"]),
  term("sound", "digital-minimalism", "Digital minimalism", ["experimental-electronic"]),
  term("sound", "ambient", "Ambient"),
  term("sound", "drone", "Drone"),
  term("sound", "experimental-ambient", "Experimental ambient", ["ambient"]),
  term("sound", "downtempo", "Downtempo"),
  term("sound", "trip-hop", "Trip-hop"),
  term("sound", "reggae", "Reggae"),
  term("sound", "roots-reggae", "Roots reggae", ["reggae"]),
  term("sound", "dub-reggae", "Dub reggae", ["reggae"]),
  term("sound", "digital-dub", "Digital dub", ["dub-reggae"]),
  term("sound", "dub-electronica", "Dub electronica"),
  term("sound", "amapiano", "Amapiano"),
  term("sound", "private-school-amapiano", "Private school amapiano", ["amapiano"]),
  term("sound", "gqom", "Gqom"),
  term("sound", "trance", "Trance", ["electronic"]),
  term("sound", "psytrance", "Psytrance", ["trance"]),
  term("sound", "kuduro", "Kuduro"),
  term("sound", "batida", "Batida"),
  term("sound", "tarraxinha", "Tarraxinha"),
  term("sound", "xigaza", "Xigaza", ["electronic"]),
  term("sound", "kwaito", "Kwaito"),
  term("sound", "hip-hop", "Hip-hop"),
  term("sound", "abstract-rap", "Abstract rap", ["hip-hop"]),
  term("sound", "experimental-rap", "Experimental rap", ["hip-hop"]),
  term("sound", "instrumental-hip-hop", "Instrumental hip-hop", ["hip-hop"]),
  term("sound", "jazz-rap", "Jazz rap", ["hip-hop"]),
  term("sound", "boom-bap", "Boom bap", ["hip-hop"]),
  term("sound", "trap", "Trap", ["hip-hop"]),
  term("sound", "sungura", "Sungura"),
  term("sound", "trapsu", "TrapSu", ["trap", "sungura"]),
  term("sound", "grime", "Grime"),
  term("sound", "drill", "Drill", ["hip-hop"]),
  term("sound", "jazz", "Jazz"),
  term("sound", "contemporary-jazz", "Contemporary jazz", ["jazz"]),
  term("sound", "jazz-funk", "Jazz-funk", ["jazz"]),
  term("sound", "jazz-fusion", "Jazz fusion", ["jazz"]),
  term("sound", "spiritual-jazz", "Spiritual jazz", ["jazz"]),
  term("sound", "avant-garde-jazz", "Avant-garde jazz", ["jazz"]),
  term("sound", "free-jazz", "Free jazz", ["jazz"]),
  term("sound", "vocal-jazz", "Vocal jazz", ["jazz"]),
  term("sound", "rnb", "R&B"),
  term("sound", "alternative-rnb", "Alternative R&B", ["rnb"]),
  term("sound", "neo-soul", "Neo-soul", ["rnb"]),
  term("sound", "soul", "Soul"),
  term("sound", "funk", "Funk"),
  term("sound", "alternative-rock", "Alternative rock"),
  term("sound", "indie-pop", "Indie pop"),
  term("sound", "pop", "Pop"),
  term("sound", "classical", "Classical"),
  term("sound", "composed-solo-piano", "Composed solo piano"),
  term("sound", "chimurenga", "Chimurenga"),
  term("sound", "mbira", "Mbira music"),
  term("sound", "afrobeat", "Afrobeat"),
  term("sound", "afrobeats", "Afrobeats"),
  term("sound", "electronic", "Electronic"),
  term("sound", "electronica", "Electronica", ["electronic"]),
  term("sound", "experimental", "Experimental"),
  term("sound", "acid-techno", "Acid techno", ["techno"]),
  term("sound", "drill-and-bass", "Drill and bass", ["experimental-electronic"]),
  term("sound", "alternative-hip-hop", "Alternative hip-hop", ["hip-hop"]),
  term("sound", "hardcore-hip-hop", "Hardcore hip-hop", ["hip-hop"]),
  term("sound", "gangsta-rap", "Gangsta rap", ["hip-hop"]),
  term("sound", "pop-rap", "Pop rap", ["hip-hop"]),
  term("sound", "underground-hip-hop", "Underground hip-hop", ["hip-hop"]),
  term("sound", "psychedelic-rap", "Psychedelic rap", ["hip-hop"]),
  term("sound", "cloud-rap", "Cloud rap", ["hip-hop"]),
  term("sound", "contemporary-rnb", "Contemporary R&B", ["rnb"]),
  term("sound", "rock", "Rock"),
  term("sound", "indie-rock", "Indie rock", ["rock"]),
  term("sound", "psychedelic-rock", "Psychedelic rock", ["rock"]),
  term("sound", "pop-rock", "Pop rock", ["rock"]),
  term("sound", "synth-pop", "Synth-pop", ["pop"]),
  term("sound", "folktronica", "Folktronica", ["electronic"]),
  term("sound", "progressive-house", "Progressive house", ["house"]),
  term("sound", "jazz-house", "Jazz house", ["house"]),
  term("sound", "dancehall", "Dancehall"),
  term("sound", "blues", "Blues"),
  term("sound", "gospel", "Gospel"),
  term("sound", "bebop", "Bebop", ["jazz"]),
  term("scene", "bristol-bass", "Bristol bass and techno"),
  term("scene", "saint-petersburg-microfunk", "Saint Petersburg microfunk"),
  term("scene", "london-contemporary-jazz", "London contemporary jazz"),
  term("scene", "alte", "Alté"),
  term("scene", "zimbabwean-urban-grooves", "Zimbabwean Urban Grooves"),
  term("mood", "reflective", "Reflective"),
  term("mood", "tense", "Tense"),
  term("mood", "uplifting", "Uplifting"),
  term("mood", "calm", "Calm"),
  term("activity", "deep-work", "Deep work"),
  term("activity", "coding", "Coding", ["deep-work"]),
  term("activity", "sleep", "Sleep"),
  term("activity", "dance", "Dance"),
  term("activity", "workout", "Workout"),
  term("purpose", "artist-focus", "Artist focus"),
  term("purpose", "label-selection", "Label selection"),
  term("purpose", "research-pile", "Research pile"),
  term("purpose", "weekly-mix", "Weekly mix"),
  term("purpose", "discovery", "Discovery"),
  term("purpose", "album-selection", "Album selection"),
];
const byId = new Map(terms.map((entry) => [entry.id, entry]));
export const TermId = Schema.Literals(terms.map((entry) => entry.id)).pipe(
  Schema.brand("MusicTermId"),
);
type TermId = typeof TermId.Type;
const TermIds = Schema.Array(TermId);
const Evidence = Schema.Struct({
  source: Schema.NonEmptyString,
  url: Schema.String.check(Schema.isPattern(/^https:\/\//)),
  subject: Schema.NonEmptyString,
});
export const Suggestion = Schema.Struct({
  term: TermId,
  scope: Schema.Literals(["playlist", "contains"]),
  status: Schema.Literals(["supported", "candidate"]),
  evidence: Schema.Array(Evidence).check(Schema.isMinLength(1)),
});
const OverrideShape = Schema.Union([
  Schema.Struct({ _tag: Schema.Literal("Replace"), facet: Facet, terms: TermIds }),
  Schema.Struct({ _tag: Schema.Literal("Adjust"), facet: Facet, add: TermIds, remove: TermIds }),
  Schema.Struct({ _tag: Schema.Literal("Suppress"), facet: Facet }),
]);
export const Override = OverrideShape.check(
  Schema.makeFilter((override) => {
    if (override._tag === "Suppress") {
      return true;
    }
    if (override._tag === "Replace") {
      return override.terms.every((id) => byId.get(id)?.facet === override.facet);
    }
    return (
      [...override.add, ...override.remove].every((id) => byId.get(id)?.facet === override.facet) &&
      !override.add.some((id) => override.remove.includes(id))
    );
  }),
);
export const LabelEvidence = Schema.Struct({
  release: Schema.NonEmptyString,
  label: Schema.NonEmptyString,
  role: Schema.Literals(["original-imprint", "reissue-imprint", "digital-credit", "distributor"]),
  sourceUrl: Schema.String.check(Schema.isPattern(/^https:\/\//)),
});

export function expandTerms(ids: ReadonlyArray<TermId>): ReadonlySet<string> {
  const expanded = new Set<string>();
  const visit = (id: string) => {
    if (expanded.has(id)) {
      return;
    }
    expanded.add(id);
    for (const parent of byId.get(id)?.parents ?? []) {
      visit(parent);
    }
  };
  for (const id of ids) {
    visit(id);
  }
  return expanded;
}

export function resolveFacet(
  facet: Facet,
  suggestions: ReadonlyArray<typeof Suggestion.Type>,
  override?: typeof Override.Type,
): ReadonlyArray<TermId> {
  const base: Array<TermId> = [];
  for (const entry of suggestions) {
    if (
      entry.status === "supported" &&
      entry.scope === "playlist" &&
      byId.get(entry.term)?.facet === facet
    ) {
      base.push(entry.term);
    }
  }
  if (!override || override.facet !== facet) {
    return [...new Set(base)];
  }
  if (override._tag === "Suppress") {
    return [];
  }
  if (override._tag === "Replace") {
    return [...new Set(override.terms)];
  }
  return [...new Set([...base.filter((id) => !override.remove.includes(id)), ...override.add])];
}
