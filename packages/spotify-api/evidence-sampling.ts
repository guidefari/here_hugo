import { Schema } from "effect";

export const SampleSize = Schema.Int.check(
  Schema.isGreaterThan(0),
  Schema.isLessThanOrEqualTo(72),
).pipe(Schema.brand("EvidenceSampleSize"));
type SampleSize = typeof SampleSize.Type;
export const Position = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)).pipe(
  Schema.brand("PlaylistPosition"),
);
type Position = typeof Position.Type;
export const samplingVersion = 1;

function rank(seed: string, position: number): number {
  let value = 2_166_136_261;
  for (const character of `${seed}:${position}`) {
    value = Math.imul(value ^ character.charCodeAt(0), 16_777_619);
  }
  return value >>> 0;
}

export function samplePositions(
  positions: ReadonlyArray<Position>,
  seed: string,
  size: SampleSize,
): ReadonlyArray<Position> {
  const ordered = [...new Set(positions)].sort((a, b) => a - b);
  if (ordered.length <= size) {
    return ordered;
  }
  const chosen: Array<Position> = [];
  for (let band = 0; band < size; band++) {
    const candidates = ordered.slice(
      Math.floor((band * ordered.length) / size),
      Math.floor(((band + 1) * ordered.length) / size),
    );
    const best = candidates.reduce<Position | undefined>((current, position) => {
      if (current === undefined || rank(seed, position) < rank(seed, current)) {
        return position;
      }
      return current;
    }, undefined);
    if (best !== undefined) {
      chosen.push(best);
    }
  }
  return chosen;
}
