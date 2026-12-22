import { labelKey } from "../shared/labels";
import type { LabelLibrary } from "../shared/labels";
import { reminderArtwork } from "../shared/reminder-artwork";
import { creditParts, isSpotifyUrl, namesFor } from "./credit-links";

type Library = typeof LabelLibrary.Type;
type Item = Library["items"][number];
export type Release = {
  album: string;
  credited: string;
  url: string;
  links: Array<string>;
  image: string | null;
  source: string | null;
  artists: Map<string, boolean>;
  tracks: Map<string, Item>;
};
export type Label = { name: string; releases: Map<string, Release> };

export const coversOf = (label: Label, limit: number) => {
  const covers: Array<string> = [];
  for (const release of label.releases.values()) {
    if (release.image && !covers.includes(release.image)) {
      covers.push(release.image);
    }
    if (covers.length === limit) {
      break;
    }
  }
  return covers;
};

export const rosterOf = (label: Label, limit: number, commaNames: ReadonlyArray<string>) => {
  const counts = new Map<string, number>();
  for (const release of label.releases.values()) {
    const individuals = new Set(
      [...release.artists].flatMap(([artist, spotify]) =>
        creditParts(artist, namesFor(spotify, commaNames)),
      ),
    );
    for (const artist of individuals) {
      counts.set(artist, (counts.get(artist) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([artist]) => artist);
};

export const leadsOf = (release: Release, commaNames: ReadonlyArray<string>) => {
  const credits = release.tracks.size
    ? [...release.tracks.values()].map(({ artist }) => artist)
    : [...release.artists.keys()];
  const counts = new Map<string, number>();
  for (const credit of credits) {
    const spotify = release.artists.get(credit) === true;
    for (const name of new Set(creditParts(credit, namesFor(spotify, commaNames)))) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  const everywhere = [...counts].filter(([, count]) => count === credits.length);
  const chosen = everywhere.length
    ? everywhere
    : [...counts].sort((a, b) => b[1] - a[1]).slice(0, 1);
  return chosen.map(([name]) => name);
};

const albumTitle = (title: string) =>
  title
    .toLowerCase()
    .replace(/ - (?:single|ep)$/, "")
    .trim();
const songTitle = (title: string) =>
  title
    .toLowerCase()
    .replace(/\s*(?:-\s*)?[([]?(?:feat\.|ft\.|featuring )\s*.*$/, "")
    .trim();
const people = (release: Release) =>
  new Set(
    [...release.artists.keys()].flatMap((credit) =>
      credit.toLowerCase().split(/,\s|\s&\s|\s\|\s|\sfeat\.?\s|\sx\s/),
    ),
  );
const isApple = (url: string) => url.startsWith("https://music.apple.com/");

function joinServices(label: Label) {
  const byTitle = new Map<string, Array<{ release: Release; people: Set<string> }>>();
  for (const release of label.releases.values()) {
    if (isApple(release.url)) {
      continue;
    }
    const key = albumTitle(release.album);
    const list = byTitle.get(key) ?? [];
    list.push({ release, people: people(release) });
    byTitle.set(key, list);
  }
  for (const copy of label.releases.values()) {
    if (!isApple(copy.url)) {
      continue;
    }
    const candidates = byTitle.get(albumTitle(copy.album));
    if (!candidates) {
      continue;
    }
    const credited = people(copy);
    const match = candidates.find(
      ({ release, people: releasePeople }) =>
        !release.links.some(isApple) && [...releasePeople].some((name) => credited.has(name)),
    );
    if (!match) {
      continue;
    }
    const { release: original } = match;
    original.links.push(copy.url);
    original.image ??= copy.image;
    const songs = new Set([...original.tracks.values()].map(({ title }) => songTitle(title)));
    for (const [url, track] of copy.tracks) {
      if (!songs.has(songTitle(track.title))) {
        original.tracks.set(url, track);
        original.artists.set(track.artist, original.artists.get(track.artist) ?? false);
      }
    }
    label.releases.delete(copy.url);
  }
}

const indexes = new WeakMap<Library, Map<string, Label>>();

export function labelIndex(library: Library) {
  const cached = indexes.get(library);
  if (cached) {
    return cached;
  }
  const labels = new Map<string, Label>();
  for (const item of library.items) {
    const key = labelKey(item.label);
    let label = labels.get(key);
    if (!label) {
      label = { name: item.label, releases: new Map() };
      labels.set(key, label);
    }
    let release = label.releases.get(item.release);
    if (!release) {
      release = {
        album: item.album || item.title,
        credited: item.album,
        url: item.release,
        links: [item.release],
        image: null,
        source: item.url.includes(".bandcamp.com/") ? (item.source ?? null) : null,
        artists: new Map(),
        tracks: new Map(),
      };
      label.releases.set(item.release, release);
    }
    release.image ??= reminderArtwork(item.image);
    if (item.artist) {
      release.artists.set(
        item.artist,
        isSpotifyUrl(item.url) && release.artists.get(item.artist) !== false,
      );
    }
    if (item.url !== item.release) {
      release.tracks.set(item.url, item);
    }
  }
  for (const label of labels.values()) {
    joinServices(label);
  }
  indexes.set(library, labels);
  return labels;
}
