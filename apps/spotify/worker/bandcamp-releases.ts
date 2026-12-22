import type { D1Database } from "@cloudflare/workers-types";
import { Effect } from "effect";
import {
  noBandcampReleases,
  readBandcampReleases,
} from "../../../packages/spotify-api/bandcamp-d1";
import type { BandcampReleases } from "../../../packages/spotify-api/bandcamp-d1";

export const bandcampReleases = (binding: D1Database, uris: ReadonlyArray<string | null>) =>
  readBandcampReleases(binding, uris).pipe(
    Effect.catchTag("BandcampStorageError", () =>
      Effect.logWarning("Bandcamp links could not be read").pipe(Effect.as(noBandcampReleases)),
    ),
  );

export function withLabel<T extends { readonly uri: string | null }>(
  item: T,
  labels: ReadonlyMap<string, string>,
): T & { readonly label?: string } {
  const label = item.uri === null ? undefined : labels.get(item.uri);
  return label === undefined ? item : { ...item, label };
}

export function withBandcampLink<T extends { readonly uri: string | null }>(
  item: T,
  releases: BandcampReleases,
): T & { readonly url?: string } {
  const url = item.uri === null ? undefined : releases.links.get(item.uri);
  return url === undefined ? item : { ...item, url };
}
