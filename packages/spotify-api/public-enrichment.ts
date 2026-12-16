import { Option } from "effect";
import type { Catalogue } from "../../apps/spotify/src/playlists";
import type { Enrichment } from "./playlist-enrichment";

export function publicEnrichment(
  catalogue: typeof Catalogue.Type,
  enrichment: typeof Enrichment.Type,
): Option.Option<typeof Enrichment.Type> {
  if (catalogue.capturedAt !== enrichment.sourceCapturedAt) {
    return Option.none();
  }
  const playlists: Record<string, (typeof Enrichment.Type.playlists)[string]> = {};
  for (const playlist of catalogue.playlists) {
    if (catalogue.hidden?.includes(playlist.id)) {
      continue;
    }
    const sounds = enrichment.playlists[playlist.id];
    if (!sounds) {
      return Option.none();
    }
    playlists[playlist.id] = sounds;
  }
  return Option.some({ ...enrichment, playlists });
}
