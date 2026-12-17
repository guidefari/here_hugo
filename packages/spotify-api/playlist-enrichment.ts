import { Schema } from "effect";
import { normalizeMusicName, supplementaryLicense } from "./music-matching";
import { terms, taxonomyVersion } from "../../apps/spotify/src/music-taxonomy";

export const ArtistRef = Schema.Struct({
  id: Schema.optionalKey(Schema.String),
  name: Schema.String,
});
export const TrackEvidence = Schema.Struct({
  trackId: Schema.optionalKey(Schema.NullOr(Schema.String)),
  isrc: Schema.optionalKey(Schema.NullOr(Schema.String)),
  position: Schema.Int,
  title: Schema.String,
  artists: Schema.Array(ArtistRef),
  album: Schema.NullOr(Schema.Struct({ id: Schema.String, name: Schema.String })),
});
export const PlaylistEvidence = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  description: Schema.String,
  tracks: Schema.Number,
  samples: Schema.Array(TrackEvidence),
  sampleSource: Schema.optionalKey(Schema.Literals(["live-sampled", "cached-opening"])),
});
export const SoundSourceUrl = Schema.String.check(
  Schema.isPattern(/^https:\/\/[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(?:\/|$)/i),
);
export const Sound = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  support: Schema.Number,
  basis: Schema.Literals([
    "release-group",
    "artist-associated",
    "curator-declared",
    "recording-associated",
  ]),
  scope: Schema.Literals(["playlist", "contains"]),
  sources: Schema.Array(SoundSourceUrl),
});
export const EnrichedPlaylist = Schema.Struct({
  sounds: Schema.Array(Sound),
  observedTracks: Schema.Number,
  matchedSamples: Schema.Number,
  nextAction: Schema.Literals([
    "review-associations",
    "resolve-provider",
    "recover-samples",
    "review-unmapped-genres",
    "empty-playlist",
  ]),
  status: Schema.Literals(["tagged", "needs-evidence", "empty", "provider-retry"]),
});
export const Enrichment = Schema.Struct({
  version: Schema.Number,
  taxonomyVersion: Schema.Int,
  generatedAt: Schema.String,
  sourceCapturedAt: Schema.optionalKey(Schema.String),
  attribution: Schema.String,
  license: Schema.String.check(Schema.isPattern(/^https:\/\/creativecommons\.org\//)),
  playlists: Schema.Record(Schema.String, EnrichedPlaylist),
});
export function soundId(name: string) {
  const normalized = normalizeMusicName(name);
  const aliases = new Map<string, string>([
    ["drum n bass", "drum-and-bass"],
    ["drum and bass", "drum-and-bass"],
    ["intelligent dance music", "idm"],
    ["hip hop", "hip-hop"],
    ["hip hop music", "hip-hop"],
    ["jazz music", "jazz"],
    ["ambient music", "ambient"],
    ["rhythm and blues", "rnb"],
    ["mbira music", "mbira"],
    ["jazz fusion", "jazz-fusion"],
    ["liquid funk", "liquid-dnb"],
    ["minimal drum and bass", "minimal-dnb"],
    ["r b", "rnb"],
  ]);
  return aliases.get(normalized) ?? normalized.replaceAll(" ", "-");
}
const soundTerms = new Map(terms.filter((t) => t.facet === "sound").map((t) => [t.id, t.label]));
const soundNames = new Map(
  terms.filter((t) => t.facet === "sound").map((t) => [normalizeMusicName(t.label), t.id]),
);
export function canonicalSound(name: string) {
  const normalized = normalizeMusicName(name);
  const id =
    soundNames.get(normalized) ??
    soundNames.get(normalized.replace(/ music$/, "")) ??
    soundId(name);
  const label = soundTerms.get(id);
  return label ? { id, label } : null;
}
export function curatorSounds(title: string) {
  const text = ` ${normalizeMusicName(title)} `;
  const explicit: ReadonlyArray<readonly [string, string]> = [
    ["electronic music", "Electronic"],
    ["electronica", "Electronica"],
    ["hiphop", "Hip-hop"],
    ["psy trance", "Psytrance"],
    ["psytrance", "Psytrance"],
    ["trance", "Trance"],
    ["kuduro", "Kuduro"],
    ["batida", "Batida"],
    ["tarraxinha", "Tarraxinha"],
    ["house", "House"],
    ["r b", "R&B"],
    ["soul", "Soul"],
    ["funk", "Funk"],
    ["dub techno", "Dub techno"],
    ["deep house", "Deep house"],
    ["microhouse", "Microhouse"],
    ["lofi house", "Lo-fi house"],
    ["lo fi house", "Lo-fi house"],
    ["microfunk", "Microfunk"],
    ["mikrofunk", "Microfunk"],
    ["liquid dnb", "Liquid DnB"],
    ["drum and bass", "Drum and bass"],
    ["jungle", "Jungle"],
    ["footwork", "Footwork"],
    ["braindance", "Braindance"],
    ["idm", "IDM"],
    ["ambient", "Ambient"],
    ["drone", "Drone"],
    ["glitch", "Glitch"],
    ["dubstep", "Dubstep"],
    ["hip hop", "Hip-hop"],
    ["jazz", "Jazz"],
    ["neo soul", "Neo-soul"],
    ["neosoul", "Neo-soul"],
    ["rnb", "R&B"],
    ["reggae", "Reggae"],
    ["amapiano", "Amapiano"],
    ["gqom", "Gqom"],
    ["kwaito", "Kwaito"],
    ["chimurenga", "Chimurenga"],
    ["mbira", "Mbira music"],
    ["afrobeat", "Afrobeat"],
    ["afrobeats", "Afrobeats"],
    ["techno", "Techno"],
    ["electro", "Electro"],
    ["grime", "Grime"],
    ["trap", "Trap"],
    ["classical", "Classical"],
  ];
  return explicit.flatMap(([phrase, label]) =>
    text.includes(` ${phrase} `)
      ? [
          {
            ...(canonicalSound(label) ?? { id: soundId(label), label }),
            support: 0,
            basis: "curator-declared",
            scope: "playlist",
            sources: [],
          } satisfies typeof Sound.Type,
        ]
      : [],
  );
}
export function mergeSounds(sounds: ReadonlyArray<typeof Sound.Type>) {
  const result = new Map<string, typeof Sound.Type>();
  for (const sound of sounds) {
    const old = result.get(sound.id);
    result.set(
      sound.id,
      old
        ? {
            ...old,
            support: old.support + sound.support,
            scope: old.scope === "playlist" || sound.scope === "playlist" ? "playlist" : "contains",
            sources: [...new Set([...old.sources, ...sound.sources])],
            basis: mergeBasis(old, sound),
          }
        : sound,
    );
  }
  return [...result.values()].sort(
    (a, b) =>
      Number(b.scope === "playlist") - Number(a.scope === "playlist") ||
      b.support - a.support ||
      a.label.localeCompare(b.label),
  );
}
function mergeBasis(old: typeof Sound.Type, next: typeof Sound.Type) {
  if (old.scope === "playlist") {
    return old.basis;
  }
  if (next.scope === "playlist") {
    return next.basis;
  }
  return old.basis;
}
export function emptyEnrichment(): typeof Enrichment.Type {
  return {
    version: 1,
    taxonomyVersion,
    generatedAt: new Date().toISOString(),
    attribution: "Genre and identity associations from MusicBrainz and Wikidata contributors.",
    license: supplementaryLicense,
    playlists: {},
  };
}
