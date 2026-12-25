import { codeToTokens } from "shiki";
import type { BundledLanguage, BundledTheme, ThemeRegistration } from "shiki";
import type { Hover } from "./hover-types";
import type { Line, Token } from "./schema";

export interface TokenColors {
  readonly light: string;
  readonly dark: string;
}

export interface SourceLine {
  readonly id: string;
  readonly text: string;
}

export function attachHovers(
  tokens: ReadonlyArray<TokenColors & { readonly text: string }>,
  hovers: ReadonlyArray<Hover>,
): ReadonlyArray<Token> {
  const cuts = new Set(hovers.flatMap((hover) => [hover.start, hover.end]));
  const pieces: Array<Token & { readonly start: number }> = [];
  let column = 0;
  for (const token of tokens) {
    const end = column + token.text.length;
    const bounds = [column, ...[...cuts].filter((cut) => cut > column && cut < end), end].sort(
      (a, b) => a - b,
    );
    for (const [index, start] of bounds.slice(0, -1).entries()) {
      const stop = bounds[index + 1] ?? end;
      const hover = hovers.find((entry) => start >= entry.start && stop <= entry.end);
      const text = token.text.slice(start - column, stop - column);
      const previous = pieces.at(-1);
      if (
        hover &&
        previous?.hover === hover.type &&
        previous.start + previous.text.length === start
      ) {
        pieces[pieces.length - 1] = { ...previous, text: previous.text + text };
      } else {
        pieces.push(
          hover
            ? { start, text, light: token.light, dark: token.dark, hover: hover.type }
            : { start, text, light: token.light, dark: token.dark },
        );
      }
    }
    column = end;
  }
  return pieces.map(({ text, light, dark, hover }) =>
    hover === undefined ? { text, light, dark } : { text, light, dark, hover },
  );
}

export interface HighlightLinesOptions {
  readonly lang?: BundledLanguage;
  readonly themes?: {
    readonly light: BundledTheme | ThemeRegistration;
    readonly dark: BundledTheme | ThemeRegistration;
  };
  readonly fallbackLight?: string;
  readonly fallbackDark?: string;
}

export async function highlightLines(
  lines: ReadonlyArray<SourceLine>,
  hovers: ReadonlyArray<Hover> = [],
  options: HighlightLinesOptions = {},
): Promise<ReadonlyArray<Line>> {
  const code = lines.map((line) => line.text).join("\n");
  const highlighted = await codeToTokens(code, {
    lang: options.lang ?? "typescript",
    themes: options.themes ?? { light: "github-light", dark: "github-dark" },
    defaultColor: false,
  });
  const fallbackLight = options.fallbackLight ?? "inherit";
  const fallbackDark = options.fallbackDark ?? "inherit";
  return lines.map((line, index) => ({
    id: line.id,
    tokens: attachHovers(
      (highlighted.tokens[index] ?? []).map((token) => ({
        text: token.content,
        light: token.htmlStyle?.["--shiki-light"] ?? fallbackLight,
        dark: token.htmlStyle?.["--shiki-dark"] ?? fallbackDark,
      })),
      hovers.filter((hover) => hover.line === index),
    ),
  }));
}
