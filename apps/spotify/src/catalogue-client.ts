import { Schema } from "effect";
import { CataloguePage, CatalogueEdit } from "./playlists";
import type { PublicFilter } from "./playlists";

export async function retryRequest(
  request: () => Promise<Response>,
  signal: AbortSignal,
  wait = (ms: number) =>
    new Promise<void>((resolve, reject) => {
      signal.throwIfAborted();
      const aborted = () => {
        clearTimeout(timer);
        reject(signal.reason);
      };
      const timer = setTimeout(() => {
        signal.removeEventListener("abort", aborted);
        resolve();
      }, ms);
      signal.addEventListener("abort", aborted, { once: true });
    }),
) {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    let response: Response;
    try {
      response = await request();
    } catch (error) {
      if (signal.aborted || attempt >= 2) {
        throw error;
      }
      await wait(400 * 2 ** attempt + Math.random() * 200);
      continue;
    }
    if (response.ok || attempt >= 2 || (response.status !== 429 && response.status < 500)) {
      return response;
    }
    const header = response.headers.get("Retry-After");
    const seconds = header === null ? Number.NaN : Number(header);
    let retry = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header ?? "") - Date.now();
    if (!Number.isFinite(retry)) {
      retry = 400 * 2 ** attempt + Math.random() * 200;
    }
    if (retry > 10_000) {
      return response;
    }
    await wait(Math.max(0, retry));
  }
}
export async function readCatalogue(
  filter: typeof PublicFilter.Type,
  cursor: string | null,
  signal: AbortSignal,
) {
  const params = new URLSearchParams({
    q: filter.q,
    genre: filter.genre,
    mood: filter.mood,
    owner: filter.owner,
    limit: "48",
  });
  if (cursor) {
    params.set("cursor", cursor);
  }
  const response = await retryRequest(
    () =>
      fetch(`/api/playlists?${params}`, {
        cache: "no-store",
        signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
      }),
    signal,
  );
  if (!response.ok) {
    throw new Error(
      response.status === 409
        ? "Catalogue changed. Reset filters to reload."
        : "Couldn’t load playlists. Try again.",
    );
  }
  return Schema.decodeUnknownSync(CataloguePage)(await response.json());
}
export async function editCatalogue(
  path: "visibility" | "publish",
  payload: unknown,
  token: string,
  signal: AbortSignal,
) {
  const response = await fetch(`/api/playlists/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Local-Token": token },
    body: JSON.stringify(payload),
    signal,
  });
  if (!response.ok) {
    throw new Error(
      "Couldn’t confirm the change. Check your local draft and public shelf before retrying.",
    );
  }
  return Schema.decodeUnknownSync(CatalogueEdit)(await response.json());
}
