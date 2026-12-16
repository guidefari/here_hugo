import type { Files } from "./edits";

export interface SearchMatch {
  readonly path: string;
  readonly line: number;
  readonly column: number;
  readonly text: string;
  readonly length: number;
}

export interface SearchOptions {
  readonly query: string;
  readonly caseSensitive: boolean;
  readonly regex: boolean;
}

export type SearchResult =
  | { readonly status: "invalid"; readonly message: string }
  | {
      readonly status: "ready";
      readonly matches: ReadonlyArray<SearchMatch>;
      readonly truncated: boolean;
    };

export function searchFiles(files: Files, options: SearchOptions, limit = 500): SearchResult {
  if (!options.query) {
    return { status: "ready", matches: [], truncated: false };
  }
  const pattern = options.regex
    ? options.query
    : options.query.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
  let expression: RegExp;
  try {
    expression = new RegExp(pattern, options.caseSensitive ? "g" : "gi");
  } catch {
    return { status: "invalid", message: "Invalid regular expression." };
  }
  const matches: Array<SearchMatch> = [];
  for (const [path, source] of Object.entries(files).sort(([left], [right]) =>
    left.localeCompare(right),
  )) {
    const lines = source.split(/\r?\n/);
    for (const [index, text] of lines.entries()) {
      for (const match of text.matchAll(expression)) {
        if (matches.length >= limit) {
          return { status: "ready", matches, truncated: true };
        }
        matches.push({
          path,
          line: index + 1,
          column: match.index + 1,
          text,
          length: match[0].length,
        });
      }
    }
  }
  return { status: "ready", matches, truncated: false };
}
