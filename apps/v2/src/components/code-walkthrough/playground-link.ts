export function playgroundHref(snapshot: string, step?: number) {
  const href = `/play/?snapshot=${snapshot}`;
  return step === undefined ? href : `${href}&from=${step}`;
}
