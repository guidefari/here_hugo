import type { Catalogue } from "../../apps/spotify/src/playlists";
import type { Enrichment } from "./playlist-enrichment";

export function applyEnrichment(
  catalogue: typeof Catalogue.Type,
  enrichment: typeof Enrichment.Type,
): typeof Catalogue.Type {
  if (enrichment.sourceCapturedAt !== catalogue.capturedAt) {
    return catalogue;
  }
  if (Object.keys(enrichment.playlists).length === 0) {
    return catalogue;
  }
  return {
    ...catalogue,
    enrichmentVersion: enrichment.generatedAt,
    attribution: enrichment.attribution,
    license: enrichment.license,
    playlists: catalogue.playlists.map((p) => {
      const enriched = enrichment.playlists[p.id];
      if (!enriched) {
        return p;
      }
      return {
        ...p,
        sounds: enriched.sounds.map((sound) => ({ ...sound, sources: sound.sources.slice(0, 3) })),
        tagStatus: enriched.status,
      };
    }),
  };
}
