import { canonicalSound } from "./playlist-enrichment";
import { normalizeMusicName } from "./music-matching";
import type { TagSet } from "./library-tags";

const families: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(jazz|bebop|bop|swing)\b/, "Jazz"],
  [/\b(hip hop|hiphop|rap|trap|drill|boom bap|grime)\b/, "Hip-hop"],
  [/\b(r b|rnb|rhythm and blues|soul|motown)\b/, "R&B & soul"],
  [/\b(reggae|dub reggae|roots reggae|dancehall|ska|rocksteady|digital dub)\b/, "Reggae & dub"],
  [/\b(rock|punk|metal|grunge|shoegaze|post rock)\b/, "Rock"],
  [/\b(classical|baroque|orchestral|chamber|opera|contemporary composition)\b/, "Classical"],
  [/\b(folk|traditional|mbira|sungura|chimurenga|bluegrass)\b/, "Folk & traditional"],
  [/\b(funk|boogie)\b/, "Funk"],
  [/\b(gospel|spirituals)\b/, "Gospel"],
  [/\b(afrobeat)\b/, "Afrobeat"],
  [/\b(afrobeats|afropop)\b/, "Afrobeats & pop"],
  [/\b(blues)\b/, "Blues"],
  [/\b(experimental|avant garde)\b/, "Experimental"],
  [/\b(singer songwriter)\b/, "Singer-songwriter"],
  [/\b(pop|disco|synthpop)\b/, "Pop"],
  [
    /\b(electronic|electronica|house|techno|ambient|idm|braindance|glitch|microsound|drum and bass|drum n bass|dnb|jungle|dubstep|garage|breakbeat|breaks|bass music|footwork|electro|trance|downtempo|trip hop|amapiano|gqom|kwaito|kuduro|batida|tarraxinha|xigaza|microfunk|halftime|dub techno|dub electronica|folktronica|broken beat|uk bass|deconstructed club|dub)\b/,
    "Electronic",
  ],
];
const vocabulary = new Map<string, string>([
  ["edm", "Electronic"],
  ["drum bass", "Electronic"],
  ["ukg", "Electronic"],
  ["electropop", "Pop"],
  ["bassline", "Electronic"],
  ["chillstep", "Electronic"],
  ["juke", "Electronic"],
  ["moombahton", "Electronic"],
  ["ragga", "Reggae & dub"],
  ["chillout", "Electronic"],
  ["hauntology", "Experimental"],
  ["world fusion", "Experimental"],
  ["electroacoustic", "Electronic"],
  ["uk funky", "Electronic"],
  ["complextro", "Electronic"],
  ["future bass", "Electronic"],
  ["horrorcore", "Hip-hop"],
  ["dark wave", "Rock"],
  ["synthwave", "Electronic"],
  ["spoken word", "Spoken word"],
  ["rapping", "Hip-hop"],
]);

export function genresToTags(names: ReadonlyArray<string>): TagSet {
  const broad = new Set<string>();
  const sounds = new Map<string, string>();
  for (const name of names) {
    const canonical = canonicalSound(name);
    const text = normalizeMusicName(canonical?.label ?? name);
    if (!text) {
      continue;
    }
    const matched = families.flatMap(([pattern, label]) => (pattern.test(text) ? [label] : []));
    const family = vocabulary.get(text);
    if (family && !matched.includes(family)) {
      matched.push(family);
    }
    if (!matched.length && !canonical && text !== "lo fi" && text !== "ballad") {
      continue;
    }
    for (const label of matched) {
      broad.add(label);
    }
    const label = canonical?.label ?? name.trim();
    if (label.length <= 80) {
      sounds.set(normalizeMusicName(label), label);
    }
  }
  return { broad: [...broad].slice(0, 12), sounds: [...sounds.values()].slice(0, 24) };
}
