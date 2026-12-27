import { Schema } from "effect";
import { validDay } from "../shared/timeline";
import { AlbumTarget } from "../shared/library-album";
import { ArtistTarget } from "../shared/library-artist";
import { CreditTarget } from "../shared/library-credit";

export const View = Schema.Literals([
  "recent",
  "timeline",
  "history",
  "artists",
  "albums",
  "tracks",
  "forgotten",
  "labels",
  "recording",
  "album",
  "artist",
  "credit",
  "saved",
  "playlists",
  "upcoming",
  "now",
]);
export function artistTarget(hash: string): typeof ArtistTarget.Type | null {
  const [path, query] = hash.split("?");
  if (path !== "#/artist") {
    return null;
  }
  const params = new URLSearchParams(query);
  if (params.getAll("service").length !== 1 || params.getAll("id").length !== 1) {
    return null;
  }
  const target = Schema.decodeUnknownOption(ArtistTarget)({
    service: params.get("service"),
    id: params.get("id"),
  });
  return target._tag === "Some" ? target.value : null;
}

export function artistHref(reference: unknown) {
  const target = Schema.decodeUnknownOption(ArtistTarget)(reference);
  return target._tag === "Some"
    ? `#/artist?${new URLSearchParams({ service: target.value.service, id: target.value.id })}`
    : null;
}

export function albumTarget(hash: string): typeof AlbumTarget.Type | null {
  const [path, query] = hash.split("?");
  if (path !== "#/album") {
    return null;
  }
  const params = new URLSearchParams(query);
  if (params.getAll("service").length !== 1 || params.getAll("id").length !== 1) {
    return null;
  }
  const target = Schema.decodeUnknownOption(AlbumTarget)({
    service: params.get("service"),
    id: params.get("id"),
  });
  return target._tag === "Some" ? target.value : null;
}

export function albumHref(reference: unknown) {
  const target = Schema.decodeUnknownOption(AlbumTarget)(reference);
  return target._tag === "Some"
    ? `#/album?${new URLSearchParams({ service: target.value.service, id: target.value.id })}`
    : null;
}
export function creditTarget(hash: string): typeof CreditTarget.Type | null {
  const [path, query] = hash.split("?");
  if (path !== "#/credit") {
    return null;
  }
  const params = new URLSearchParams(query);
  if (params.getAll("artist").length !== 1 || params.getAll("album").length > 1) {
    return null;
  }
  const target = Schema.decodeUnknownOption(CreditTarget)({
    artist: params.get("artist")?.trim(),
    album: params.get("album")?.trim() || null,
  });
  return target._tag === "Some" ? target.value : null;
}

export function creditHref(artist: string, album: string | null = null) {
  const target = Schema.decodeUnknownOption(CreditTarget)({
    artist: artist.trim(),
    album: album?.trim() || null,
  });
  if (target._tag === "None") {
    return null;
  }
  const params = new URLSearchParams({ artist: target.value.artist });
  if (target.value.album) {
    params.set("album", target.value.album);
  }
  return `#/credit?${params}`;
}

export function labelName(hash: string) {
  return new URLSearchParams(hash.slice(hash.indexOf("?") + 1)).get("name")?.trim() || null;
}

export function labelRelease(hash: string) {
  return new URLSearchParams(hash.split("?")[1]).get("release");
}

export function labelHref(name: string, release: string | null = null) {
  const label = `#/labels?name=${encodeURIComponent(name)}`;
  return release ? `${label}&release=${encodeURIComponent(release)}` : label;
}

export function forgottenYear(hash: string) {
  const [path, query] = hash.split("?");
  const year = new URLSearchParams(query).get("year") ?? "";
  return path === "#/forgotten" && /^\d{4}$/.test(year) ? year : null;
}

export const forgottenHref = (year: string | null = null) =>
  year ? `#/forgotten?year=${year}` : "#/forgotten";

export function recordingId(hash: string) {
  const id = new URLSearchParams(hash.split("?")[1]).get("id");
  return id && /^(?:[a-zA-Z0-9]{22}|apple:\d+)$/.test(id) ? id : null;
}

export function recordingHref(url: string | null) {
  const spotify = url?.match(/^https:\/\/open\.spotify\.com\/track\/([a-zA-Z0-9]{22})$/);
  const apple = url?.match(/^https:\/\/music\.apple\.com\/(?:[a-z]{2}\/)?song\/(\d+)$/);
  const id = spotify?.[1] ?? (apple ? `apple:${apple[1]}` : null);
  return id ? `#/recording?id=${id}` : null;
}
export const HomeList = Schema.Literals(["forgotten", "rotation", "played"]);

export function homeList(hash: string): typeof HomeList.Type | null {
  const [path, query] = hash.split("?");
  const list = Schema.decodeUnknownOption(HomeList)(new URLSearchParams(query).get("all"));
  return path === "#/recent" && list._tag === "Some" ? list.value : null;
}

export const homeListHref = (list: typeof HomeList.Type) => `#/recent?all=${list}`;

export const entityViews = ["artists", "albums", "tracks"] as const;
const monthPattern = /^(\d{4})-(0[1-9]|1[0-2])$/;

export const isEntityView = (view: typeof View.Type): view is (typeof entityViews)[number] =>
  view === "artists" || view === "albums" || view === "tracks";

export const monthOf = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

export const localDay = (date: Date) =>
  `${monthOf(date)}-${String(date.getDate()).padStart(2, "0")}`;

export function timelineDay(hash: string, now: Date) {
  const day = new URLSearchParams(hash.split("?")[1]).get("day") ?? "";
  const today = localDay(now);
  return validDay(day) && day >= "1970-01-01" && day <= today ? day : today;
}

export function parseRoute(hash: string, now: Date) {
  const [path = "", query = ""] = hash.replace(/^#\/?/, "").split("?");
  const view = Schema.decodeUnknownOption(View)(path);
  const month = new URLSearchParams(query).get("month") ?? "";
  return {
    view: view._tag === "Some" ? view.value : ("recent" as const),
    month: monthPattern.test(month) ? month : monthOf(now),
  };
}

export function knownRoute(hash: string) {
  const [path = ""] = hash.replace(/^#\/?/, "").split("?");
  return path === "" || Schema.decodeUnknownOption(View)(path)._tag === "Some";
}

export function routeHref(view: typeof View.Type, month: string) {
  return isEntityView(view) ? `#/${view}?month=${month}` : `#/${view}`;
}

export function monthOffset(month: string) {
  const match = monthPattern.exec(month);
  return match ? -new Date(Number(match[1]), Number(match[2]) - 1, 1).getTimezoneOffset() : 0;
}

const shortMonths = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function monthLabel(month: string, length: "short" | "long" = "long") {
  const match = monthPattern.exec(month);
  if (match && length === "short") {
    return shortMonths[Number(match[2]) - 1] ?? month;
  }
  return match
    ? new Date(Number(match[1]), Number(match[2]) - 1, 1).toLocaleDateString("en-GB", {
        month: length,
        year: length === "long" ? "numeric" : undefined,
      })
    : month;
}

export function monthsSince(earliest: number | null, now: Date) {
  const start = new Date(earliest ?? now.getTime());
  const months: Array<string> = [];
  const cursor = new Date(now.getFullYear(), now.getMonth(), 1);
  while (
    cursor.getFullYear() > start.getFullYear() ||
    (cursor.getFullYear() === start.getFullYear() && cursor.getMonth() >= start.getMonth())
  ) {
    months.push(monthOf(cursor));
    cursor.setMonth(cursor.getMonth() - 1);
  }
  return months.length > 0 ? months : [monthOf(now)];
}
