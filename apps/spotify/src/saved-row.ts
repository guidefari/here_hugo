import type { LibraryItem } from "../../../packages/spotify-api/saved-library";
import type { CommaNames } from "./credit-links";
import type { LogRowInput, RowTime } from "./LogRow";
import { albumHref } from "./route";
import { date } from "./room";

export const savedTime = (savedAt: number | null): RowTime => {
  if (savedAt === null) {
    return { kind: "unknown", reason: "Save date not provided" };
  }
  const iso = new Date(savedAt).toISOString();
  return { kind: "saved", iso, text: date(iso) };
};

type Input = {
  readonly item: typeof LibraryItem.Type;
  readonly index: number;
  readonly scope: string;
  readonly commaNames: CommaNames;
};

export const savedSongRow = ({ item, index, scope, commaNames }: Input): LogRowInput => ({
  id: `${scope}-${index}`,
  key: `${item.url ?? item.title}-${index}`,
  kind: "track",
  title: item.title || "Untitled",
  href: item.url,
  art: null,
  albumRef: item.albumRef,
  credit: item.artist,
  artistRefs: item.artistRefs,
  commaNames,
  release: item.album,
  releaseHref: albumHref(item.albumRef),
  source: null,
  time: savedTime(item.savedAt),
  lead: null,
  plays: null,
});
