import { appleAlbums, appleSongs, catalog, musicBrainzLabel, spotifyAlbums } from "./label-catalog";
import { indexKey, library, readIndex, spotifyAlbum } from "./record-labels";
import type { Credit } from "./record-labels";
import type { Store } from "./poll";
import { spotifyCooling } from "../../../packages/spotify-api/cooldown";
import { Effect } from "effect";
import {
  MetadataCatalog,
  metadataCatalogLayer,
} from "../../../packages/spotify-api/catalog-client";

const interval = 300_000;
const refresh = 30 * 86_400_000;
const last = (url: string) => url.slice(url.lastIndexOf("/") + 1);
const ids = (urls: Array<string>) => urls.map(last).join(",");
const code = (value: string | null | undefined) =>
  value && /^(?:\d{12,14}|\d{8})$/.test(value) ? value : null;
const musicBrainzReady = Effect.fn("Labels.musicBrainzReady")(function* (now: number) {
  const client = yield* MetadataCatalog;
  const state = yield* client.limit("https://musicbrainz.org/ws/2/release/");
  return state.until <= now;
});

export async function collectLabels(store: Store, now: number, send: typeof fetch = fetch) {
  const state = await readIndex(store);
  if (state.next > now) {
    return;
  }
  const { entries, links: known } = await library(store);
  const links = { ...state.links };
  const releases = { ...state.releases };
  const fallback = { ...state.fallback };
  const songs: Array<string> = [];
  const albums = new Set<string>();
  for (const url of entries.keys()) {
    const release = known.get(url) ?? links[url];
    if (release) {
      links[url] = release;
      albums.add(release);
    } else if (release === undefined && url.includes("/song/")) {
      songs.push(url);
    }
  }
  const pending = Array.from(albums).filter(
    (url) => !releases[url] || releases[url].checked <= now - refresh,
  );
  const spotify = pending
    .filter((url) => url.startsWith("https://open.spotify.com/album/"))
    .slice(0, 20);
  const apple = pending.filter((url) => url.startsWith("https://music.apple.com/"));
  const barcode = Array.from(albums, (release) => releases[release]).find(
    (row) => !row?.label && row?.barcode && fallback[row.barcode] === undefined,
  )?.barcode;
  const read = (url: string) => catalog(store, url, send);
  type Provider = "apple" | "spotify" | "musicbrainz";
  const providers: ReadonlyArray<Provider> = ["apple", "spotify", "musicbrainz"];
  const pendingByProvider: Record<Provider, boolean> = {
    apple: Boolean(songs.length || apple.length),
    spotify: spotify.length > 0 && !(await spotifyCooling(store, "catalog", now)),
    musicbrainz:
      Boolean(barcode) &&
      (await musicBrainzReady(now).pipe(
        Effect.provide(metadataCatalogLayer(store, send)),
        Effect.runPromise,
      )),
  };
  const jobs: Record<Provider, () => Promise<void>> = {
    apple: async () => {
      const urls = songs.length ? songs : apple;
      const region = urls[0]?.split("/")[3];
      const batch = urls
        .filter((url) => url.split("/")[3] === region)
        .slice(0, songs.length ? 100 : 50);
      const base = `https://music.apple.com/${region}`;
      const api = `https://api.music.apple.com/v1/catalog/${region}`;
      const save = (row: ReturnType<typeof appleAlbums>["data"][number]) => {
        const release = `${base}/album/${row.id}`;
        releases[release] = {
          label: row.attributes.recordLabel?.trim() || null,
          barcode: code(row.attributes.upc),
          image: null,
          checked: now,
        };
        return release;
      };
      if (songs.length) {
        const { data } = appleSongs(await read(`${api}/songs?ids=${ids(batch)}&include=albums`));
        for (const url of batch) {
          const matches = data.filter((s) => s.id === last(url));
          const albums = matches[0]?.relationships.albums.data;
          links[url] =
            matches.length === 1 && albums?.length === 1 && albums[0] ? save(albums[0]) : "";
        }
        return;
      }
      const { data } = appleAlbums(await read(`${api}/albums?ids=${ids(batch)}`));
      for (const url of batch) {
        const row = data.find((a) => a.id === last(url));
        if (row) {
          save(row);
        } else {
          releases[url] = empty(now);
        }
      }
    },
    spotify: async () => {
      const { albums } = spotifyAlbums(
        await read(`https://api.spotify.com/v1/albums?ids=${ids(spotify)}`),
      );
      for (const url of spotify) {
        const row = albums.find((a) => a && spotifyAlbum(a.id) === url);
        releases[url] = row
          ? {
              checked: now,
              label: row.label?.trim() || null,
              barcode: code(row.external_ids?.upc),
              image: row.images?.at(-1)?.url ?? null,
            }
          : empty(now);
      }
    },
    musicbrainz: async () => {
      if (!barcode) {
        return;
      }
      const raw = await read(
        `https://musicbrainz.org/ws/2/release/?query=barcode%3A${barcode}&fmt=json&limit=2`,
      );
      fallback[barcode] = musicBrainzLabel(raw, barcode);
    },
  };
  const ready = providers.filter((provider) => pendingByProvider[provider]);
  const turn = state.turn + 1;
  const provider = ready.length ? ready[state.turn % ready.length] : undefined;
  if (!provider && Array.from(known).every(([key, value]) => state.links[key] === value)) {
    return;
  }
  try {
    if (provider) {
      await jobs[provider]();
    }
  } catch (error) {
    if (provider === "spotify" && (await spotifyCooling(store, "catalog", now))) {
      await store.put(indexKey, JSON.stringify({ ...state, next: now + interval, turn }));
      return;
    }
    const retry =
      typeof error === "object" && error && "retry" in error && typeof error.retry === "string"
        ? error.retry
        : undefined;
    const deadline =
      retry && /^\d+$/.test(retry) ? now + Number(retry) * 1000 : Date.parse(retry ?? "");
    const next = Math.max(now + 6 * interval, Number.isFinite(deadline) ? deadline : 0);
    await store.put(indexKey, JSON.stringify({ ...state, next, turn }));
    throw new Error("Label catalog paused", { cause: error });
  }
  await store.put(
    indexKey,
    JSON.stringify({ links, releases, fallback, turn, next: now + interval }),
  );
}
function empty(checked: number): Credit {
  return { checked, image: null, label: null, barcode: null };
}
