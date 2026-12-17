import { canonicalSound } from "./playlist-enrichment";
import type { Sound } from "./playlist-enrichment";

interface TaggedEntity {
  readonly id: string;
  readonly genres?: ReadonlyArray<{ readonly name: string; readonly count: number }>;
  readonly tags?: ReadonlyArray<{ readonly name: string; readonly count: number }>;
}
export function musicBrainzSounds(
  entity: TaggedEntity,
  kind: "artist" | "recording" | "release-group",
): ReadonlyArray<typeof Sound.Type> {
  const votes = new Map<string, { id: string; label: string; count: number }>();
  for (const tag of [...(entity.genres ?? []), ...(entity.tags ?? [])]) {
    const sound = canonicalSound(tag.name);
    if (!sound || tag.count <= 0) {
      continue;
    }
    const previous = votes.get(sound.id);
    if (!previous || previous.count < tag.count) {
      votes.set(sound.id, { ...sound, count: tag.count });
    }
  }
  const maximum = Math.max(0, ...[...votes.values()].map((tag) => tag.count));
  let basis: typeof Sound.Type.basis = "release-group";
  if (kind === "artist") {
    basis = "artist-associated";
  }
  if (kind === "recording") {
    basis = "recording-associated";
  }
  return [...votes.values()]
    .filter((tag) => tag.count >= maximum * 0.2)
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
    .slice(0, 6)
    .map((tag) => ({
      id: tag.id,
      label: tag.label,
      support: 1,
      basis,
      scope: "contains",
      sources: [`https://musicbrainz.org/${kind}/${entity.id}`],
    }));
}
