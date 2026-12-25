export function restingPositions(
  order: ReadonlyArray<string>,
  positions: ReadonlyMap<string, number>,
): Map<string, number> {
  const resting = new Map<string, number>();
  let previous = -1;
  for (const id of order) {
    const position = positions.get(id);
    if (position === undefined) {
      resting.set(id, previous + 1);
    } else {
      previous = position;
    }
  }
  return resting;
}
