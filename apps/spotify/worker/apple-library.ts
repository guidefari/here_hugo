import { Effect, Redacted, Schema, Option } from "effect";
import {
  AppleCatalog,
  appleMusicLink,
  artworkUrl,
  catalogLayer,
} from "@planetaryescape/opensound/apple-effect";
import { appleFetch } from "./apple-client";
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
export async function appleTarget(
  input: string,
  store: Store,
  hidden: typeof ListeningVisibility.Type,
  signal: AbortSignal,
  send: (url: string, init: RequestInit) => Promise<Response> = fetch,
): Promise<MusicTarget | null> {
  const link = appleMusicLink(input, "za");
  if (!link) {
    return null;
  }
  const { url, storefront: region, kind: path, id } = link;
  if (path !== "song" && path !== "album" && path !== "artist") {
    return null;
  }
  const grant = auth(await store.get("apple:grant"));
  if (Option.isNone(grant)) {
    return null;
  }
  const a = await Effect.flatMap(AppleCatalog, (c) => c.resource(region, `${path}s`, id)).pipe(
    Effect.provide(catalogLayer({ token: Effect.succeed(Redacted.make(grant.value.developer)) })),
    appleFetch(send, signal),
    Effect.match({ onSuccess: (item) => item.attributes, onFailure: () => null }),
    Effect.runPromise,
  );
  if (!a) {
    return null;
  }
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
    artworkUrl: artworkUrl(a.artwork?.url ?? "", 240),
  };
}
