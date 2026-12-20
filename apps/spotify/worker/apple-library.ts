import { Schema, Option } from "effect";
import type { SavedPage, LibraryKind } from "../../../packages/spotify-api/saved-library";
import type { ListeningVisibility } from "../../../packages/spotify-api/listening";
import type { MusicTarget } from "../shared/reminders";
import { appleArtwork } from "../shared/reminder-artwork";
import type { Store } from "./poll";

const pair = Schema.decodeUnknownOption(Schema.Tuple([Schema.String, Schema.String]));
const address = /^https:\/\/music\.apple\.com\/([a-z]{2})\/(song|artist|album)\/(\d+)$/;
const normalize = (s: string) => s.normalize("NFC").trim().toLowerCase();
export async function appleLibrary(
  store: Store,
  page: typeof SavedPage.Type,
  kind: typeof LibraryKind.Type,
) {
  if (kind === "playlist") {
    return page;
  }
  const raw = await store.get(`apple:covers:v1:${kind}`);
  if (!raw) {
    return page;
  }
  const cache = Schema.decodeUnknownSync(Schema.Record(Schema.String, Schema.Unknown))(
    JSON.parse(raw),
  );
  const artwork: Record<string, string> = {};
  const items = page.items.map((item) => {
    const id = item.url?.match(/^https:\/\/music\.apple\.com\/(?:[a-z]{2}\/)?song\/(\d+)$/)?.[1];
    const key = id
      ? `id:${id}`
      : JSON.stringify(
          [item.title, item.artist, kind === "track" ? item.album : ""].map(normalize),
        );
    const value = pair(cache[key]);
    if (Option.isNone(value)) {
      return item;
    }
    const [url, image] = value.value;
    const parsed = address.exec(url);
    if (
      !parsed ||
      parsed[2] !== (kind === "track" ? "song" : kind) ||
      (id && parsed[3] !== id) ||
      !appleArtwork(image)
    ) {
      return item;
    }
    artwork[url] = image;
    return { ...item, url };
  });
  return { ...page, items, artwork };
}

const auth = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ developer: Schema.NonEmptyString })),
);
const catalog = Schema.decodeUnknownOption(
  Schema.Struct({
    data: Schema.Tuple([
      Schema.Struct({
        id: Schema.String,
        type: Schema.String,
        attributes: Schema.Struct({
          name: Schema.NonEmptyString,
          artistName: Schema.optionalKey(Schema.String),
          albumName: Schema.optionalKey(Schema.String),
          artwork: Schema.optionalKey(Schema.Struct({ url: Schema.String })),
        }),
      }),
    ]),
  }),
);
function canonicalLink(input: string) {
  const parts =
    /^https:\/\/music\.apple\.com\/(?:([a-z]{2})\/)?(song|artist|album)\/(?:[^/?#]+\/)?(\d+)\/?(?:\?([^#]*))?$/.exec(
      input,
    );
  if (!parts) {
    return "";
  }
  const [, region = "za", kind, id, query] = parts;
  const song = new URLSearchParams(query).get("i");
  const suffix = kind === "album" && song ? `song/${song}` : `${kind}/${id}`;
  return `https://music.apple.com/${region}/${suffix}`;
}
export async function appleTarget(
  input: string,
  store: Store,
  hidden: typeof ListeningVisibility.Type,
  signal: AbortSignal,
  send: (url: string, init: RequestInit) => Promise<Response> = fetch,
): Promise<MusicTarget | null> {
  const url = canonicalLink(input);
  const match = address.exec(url);
  if (!match) {
    return null;
  }
  const [, region, path, id] = match;
  if (!id || !region || (path !== "song" && path !== "album" && path !== "artist")) {
    return null;
  }
  const grant = auth(await store.get("apple:grant"));
  if (Option.isNone(grant)) {
    return null;
  }
  const result = await send(`https://api.music.apple.com/v1/catalog/${region}/${path}s/${id}`, {
    headers: { Authorization: `Bearer ${grant.value.developer}` },
    signal,
    redirect: "manual",
  });
  if (!result.ok) {
    return null;
  }
  const data = catalog(await result.json());
  if (Option.isNone(data)) {
    return null;
  }
  const record = data.value.data[0];
  if (record.id !== id || record.type !== `${path}s`) {
    return null;
  }
  const a = record.attributes;
  const artistName = path === "artist" ? a.name : a.artistName;
  const album = path === "album" ? a.name : a.albumName;
  if (
    !artistName ||
    hidden.artists.includes(artistName) ||
    hidden.tracks.includes(input) ||
    hidden.tracks.includes(url) ||
    hidden.tracks.includes(`apple:song:${id}`) ||
    hidden.albums.some((x) => x.artist === artistName && x.album === album)
  ) {
    return null;
  }
  return {
    source: "apple_music",
    kind: path === "song" ? "track" : path,
    providerId: id,
    url,
    title: a.name,
    artistName,
    artworkUrl: appleArtwork(a.artwork?.url.replace("{w}", "240").replace("{h}", "240")),
  };
}
