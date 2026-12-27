import { Schema } from "effect";
import { normalizeMusicName } from "./music-matching";

export const libraryTagsKey = "library:tags:v1";
const Tag = Schema.String.check(Schema.isPattern(/\S/), Schema.isMaxLength(80));
export const TagSet = Schema.Struct({
  broad: Schema.Array(Tag).check(Schema.isMaxLength(12)),
  sounds: Schema.Array(Tag).check(Schema.isMaxLength(24)),
});
export type TagSet = typeof TagSet.Type;
export const TagAssignment = Schema.Struct({
  ...TagSet.fields,
  basis: Schema.Literals([
    "artist-declared",
    "release-metadata",
    "artist-associated",
    "existing",
    "owner",
  ]),
  sources: Schema.Array(Schema.String.check(Schema.isPattern(/^https:\/\//))).check(
    Schema.isMaxLength(12),
  ),
  inferred: Schema.optionalKey(Schema.Literal(true)),
  model: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^jev-/), Schema.isMaxLength(64))),
}).check(
  Schema.makeFilter((assignment) =>
    assignment.inferred
      ? assignment.basis === "artist-associated" && assignment.model !== undefined
      : assignment.model === undefined,
  ),
);
export type TagAssignment = typeof TagAssignment.Type;
export const TagSnapshot = Schema.Struct({
  version: Schema.Literal(1),
  generatedAt: Schema.String,
  attribution: Schema.String,
  subjects: Schema.Record(Schema.String, TagAssignment),
});
export type TagSnapshot = typeof TagSnapshot.Type;
export const TagTarget = Schema.String.check(Schema.isPattern(/\S/), Schema.isMaxLength(2048));
export const TagEdit = Schema.Struct({
  key: TagTarget,
  tags: Schema.NullOr(TagSet),
  revision: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
});
export type TagEdit = typeof TagEdit.Type;
export const TagState = Schema.Struct({
  key: TagTarget,
  assignment: Schema.NullOr(TagAssignment),
  overridden: Schema.Boolean,
  revision: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
}).check(
  Schema.makeFilter((state) =>
    state.overridden
      ? state.revision > 0 && state.assignment?.basis === "owner"
      : state.assignment?.basis !== "owner",
  ),
);
export type TagState = typeof TagState.Type;

export interface TagSubject {
  readonly title: string;
  readonly artist: string;
  readonly album: string;
  readonly url: string | null;
  readonly artistRefs?: ReadonlyArray<{ readonly name: string }> | undefined;
}
export function tagSubjectKeys(item: TagSubject, kind: string): ReadonlyArray<string> {
  const artist = normalizeMusicName(kind === "artist" ? item.title : item.artist);
  const album = normalizeMusicName(kind === "album" ? item.title : item.album);
  const exact = item.url ? [item.url] : [];
  if (kind === "playlist") {
    return exact;
  }
  const track =
    kind === "track"
      ? [`track:${JSON.stringify([artist, album, normalizeMusicName(item.title)])}`]
      : [];
  const release =
    kind !== "artist" && album && artist ? [`album:${JSON.stringify([artist, album])}`] : [];
  const artists = item.artistRefs?.length
    ? item.artistRefs.map((credit) => `artist:${normalizeMusicName(credit.name)}`)
    : artist
      ? [`artist:${artist}`]
      : [];
  return [...exact, ...track, ...release, ...artists];
}

export function tagTarget(item: TagSubject, service: string, kind: string): string {
  return item.url ?? `${service}:${kind}:${JSON.stringify([item.title, item.artist, item.album])}`;
}

export function resolveTags(
  item: TagSubject,
  kind: string,
  snapshot: TagSnapshot,
): TagAssignment | null {
  let estimate: TagAssignment | null = null;
  for (const key of tagSubjectKeys(item, kind)) {
    const found = snapshot.subjects[key];
    if (found && (found.broad.length || found.sounds.length)) {
      if (found.inferred) {
        estimate ??= found;
        continue;
      }
      if (key.startsWith("artist:") && kind !== "artist") {
        return { ...found, basis: "artist-associated" };
      }
      return found;
    }
  }
  return estimate;
}

const uniqueTags = (values: ReadonlyArray<string>) => [
  ...new Map(values.map((value) => [normalizeMusicName(value), value.trim()])).values(),
];

export function ownerTags(tags: TagSet): TagAssignment {
  return {
    broad: uniqueTags(tags.broad),
    sounds: uniqueTags(tags.sounds),
    basis: "owner",
    sources: [],
  };
}

export const emptyTagSnapshot: TagSnapshot = {
  version: 1,
  generatedAt: "",
  attribution: "",
  subjects: {},
};
