import { rename, writeFile } from "node:fs/promises";
import { Schema } from "effect";
import { TagSnapshot, resolveTags, tagSubjectKeys } from "../../packages/spotify-api/library-tags";
import { LibraryItem, LibraryKind, LibraryService } from "../../packages/spotify-api/saved-library";

const root = ".cache/library-tags";
const path = `${root}/apple-genres.json`;
const perRequest = 150;
const pause = 3500;

const inventory = Schema.decodeUnknownSync(
  Schema.Struct({
    items: Schema.Array(
      Schema.Struct({ ...LibraryItem.fields, kind: LibraryKind, service: LibraryService }),
    ),
  }),
)(await Bun.file(`${root}/inventory.json`).json());
const snapshot = Schema.decodeUnknownSync(TagSnapshot)(
  await Bun.file(`${root}/snapshot.json`).json(),
);
const Row = Schema.Struct({
  key: Schema.NonEmptyString,
  names: Schema.Array(Schema.NonEmptyString),
  source: Schema.String.check(Schema.isPattern(/^https:\/\//)),
  basis: Schema.Literals(["release-metadata", "artist-associated"]),
});
const Lookup = Schema.Struct({
  results: Schema.Array(
    Schema.Struct({
      wrapperType: Schema.String,
      trackId: Schema.optionalKey(Schema.Number),
      collectionId: Schema.optionalKey(Schema.Number),
      artistId: Schema.optionalKey(Schema.Number),
      primaryGenreName: Schema.optionalKey(Schema.String),
    }),
  ),
});

const idOf = (url: string) => {
  const match =
    /^https:\/\/music\.apple\.com\/([a-z]{2})\/(song|album|artist)\/(?:[^?]*\/)?(\d+)(?:\?(?:.*&)?i=(\d+))?/.exec(
      url,
    );
  return match ? { country: match[1] ?? "us", id: match[4] ?? match[3] ?? "" } : null;
};

type Item = (typeof inventory.items)[number];
const wanted = new Map<string, Map<string, Array<Item>>>();
for (const item of inventory.items) {
  const found = item.service === "apple_music" && item.url ? idOf(item.url) : null;
  const current = resolveTags(item, item.kind, snapshot);
  if (!found || item.kind === "playlist" || (current && !current.inferred)) {
    continue;
  }
  const ids = wanted.get(found.country) ?? new Map<string, Array<Item>>();
  ids.set(found.id, [...(ids.get(found.id) ?? []), item]);
  wanted.set(found.country, ids);
}

const rows: Array<typeof Row.Type> = [];
let asked = 0;
let answered = 0;
for (const [country, ids] of wanted) {
  const all = [...ids.keys()];
  for (let start = 0; start < all.length; start += perRequest) {
    const batch = all.slice(start, start + perRequest);
    const response = await fetch(
      `https://itunes.apple.com/lookup?id=${batch.join(",")}&country=${country}`,
      { signal: AbortSignal.timeout(30_000) },
    );
    if (!response.ok) {
      throw new Error(`Apple lookup stopped (${response.status}); saved rows are kept`);
    }
    asked += batch.length;
    for (const result of Schema.decodeUnknownSync(Lookup)(await response.json()).results) {
      const id = String(
        result.wrapperType === "track"
          ? result.trackId
          : result.wrapperType === "collection"
            ? result.collectionId
            : result.artistId,
      );
      const names = (result.primaryGenreName ?? "")
        .split("/")
        .map((name) => (name === "Dance" ? "Electronic" : name.trim()))
        .filter((name) => name && name !== "Music");
      const items = ids.get(id);
      if (!items || !names.length) {
        continue;
      }
      answered += 1;
      for (const item of items) {
        for (const key of tagSubjectKeys(item, item.kind)) {
          if (item.kind === "artist" || !key.startsWith("artist:")) {
            rows.push({
              key,
              names,
              source: item.url ?? "",
              basis: item.kind === "artist" ? "artist-associated" : "release-metadata",
            });
          }
        }
      }
    }
    await writeFile(`${path}.next`, JSON.stringify(rows), { mode: 0o600 });
    await rename(`${path}.next`, path);
    console.log(JSON.stringify({ phase: "apple", country, asked, answered }));
    await Bun.sleep(pause);
  }
}
