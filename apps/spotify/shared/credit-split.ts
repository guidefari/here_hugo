import { Schema } from "effect";

export const CreditNames = Schema.Struct({
  names: Schema.Array(Schema.NonEmptyString),
});

const separator = ", ";

export function splitSpotifyCredit(text: string, commaNames: ReadonlyArray<string>) {
  const trimmed = text.trim();
  if (!trimmed) {
    return [];
  }
  const known = commaNames
    .filter((name) => name.includes(separator))
    .sort((a, b) => b.length - a.length);
  const parts: Array<string> = [];
  let rest = trimmed;
  while (rest) {
    const match = known.find((name) => rest === name || rest.startsWith(`${name}${separator}`));
    const next = match ?? rest.split(separator, 1)[0] ?? rest;
    parts.push(next);
    rest = rest.slice(next.length).replace(/^, /, "");
  }
  return parts.filter((part) => part.trim() !== "");
}
