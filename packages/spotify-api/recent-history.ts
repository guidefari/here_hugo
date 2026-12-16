export interface HistoryCursor {
  readonly after?: number;
  readonly before?: number;
}
export function historyCursor(next: string): HistoryCursor {
  const url = new URL(next);
  if (
    url.origin !== "https://api.spotify.com" ||
    url.pathname !== "/v1/me/player/recently-played"
  ) {
    throw new Error("Unexpected Spotify history cursor");
  }
  const after = url.searchParams.get("after");
  const before = url.searchParams.get("before");
  if ((after === null) === (before === null)) {
    throw new Error("Invalid Spotify history cursor");
  }
  const value = Number(after ?? before);
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error("Invalid Spotify history cursor");
  }
  return after !== null ? { after: value } : { before: value };
}
export async function collectRecent<A extends { readonly playedAt: string; readonly uri: string }>(
  read: (
    cursor: HistoryCursor,
  ) => Promise<{ readonly items: ReadonlyArray<A>; readonly next: string | null }>,
  after?: number,
) {
  let cursor: HistoryCursor = after === undefined ? {} : { after };
  const cursors = new Set<string>();
  const entries = new Map<string, A>();
  for (let page = 0; page < 20; page++) {
    const key = JSON.stringify(cursor);
    if (cursors.has(key)) {
      throw new Error("Repeated Spotify history cursor");
    }
    cursors.add(key);
    const result = await read(cursor);
    for (const item of result.items) {
      if (!Number.isFinite(Date.parse(item.playedAt))) {
        throw new Error("Invalid Spotify play timestamp");
      }
      if (after === undefined || Date.parse(item.playedAt) > after) {
        entries.set(JSON.stringify([item.playedAt, item.uri]), item);
      }
    }
    const reachedCheckpoint =
      after !== undefined && result.items.some((item) => Date.parse(item.playedAt) <= after);
    if (!result.next || reachedCheckpoint) {
      return [...entries.values()].sort((a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt));
    }
    cursor = historyCursor(result.next);
  }
  throw new Error("Spotify history page limit reached");
}
