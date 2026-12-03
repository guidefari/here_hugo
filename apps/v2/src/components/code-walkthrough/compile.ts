import { codeToTokens } from "shiki";
import { Schema } from "effect";
import { computeHovers } from "./hover-types";
import type { Hover } from "./hover-types";
import { Walkthrough } from "./schema";

export interface SourceLine {
  readonly id: string;
  readonly text: string;
}

export interface SourceFrame {
  readonly title: string;
  readonly filename: string;
  readonly explanation: string;
  readonly implication: string;
  readonly docs?: ReadonlyArray<{ readonly label: string; readonly href: string }>;
  readonly lines: ReadonlyArray<SourceLine>;
  readonly focus: ReadonlyArray<string>;
}

interface CompiledToken {
  readonly text: string;
  readonly color: string;
  readonly hover?: string;
}

function validate(frames: ReadonlyArray<SourceFrame>) {
  const contents = new Map<string, string>();
  for (const frame of frames) {
    const ids = new Set<string>();
    for (const line of frame.lines) {
      if (ids.has(line.id)) {
        throw new Error(`Duplicate line ${line.id} in ${frame.title}`);
      }
      if (contents.has(line.id) && contents.get(line.id) !== line.text) {
        throw new Error(`Line ${line.id} changes text; give the replacement a new id`);
      }
      ids.add(line.id);
      contents.set(line.id, line.text);
    }
    for (const id of frame.focus) {
      if (!ids.has(id)) {
        throw new Error(`Missing focus target ${id} in ${frame.title}`);
      }
    }
  }
}

export function attachHovers(
  tokens: ReadonlyArray<{ readonly text: string; readonly color: string }>,
  hovers: ReadonlyArray<Hover>,
): ReadonlyArray<CompiledToken> {
  const cuts = new Set(hovers.flatMap((hover) => [hover.start, hover.end]));
  const pieces: Array<CompiledToken & { readonly start: number }> = [];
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
            ? { start, text, color: token.color, hover: hover.type }
            : { start, text, color: token.color },
        );
      }
    }
    column = end;
  }
  return pieces.map((piece) =>
    piece.hover === undefined
      ? { text: piece.text, color: piece.color }
      : { text: piece.text, color: piece.color, hover: piece.hover },
  );
}

export async function compile(
  title: string,
  frames: ReadonlyArray<SourceFrame>,
  symbols: ReadonlyArray<string> = [],
) {
  validate(frames);
  const codes = frames.map((frame) => frame.lines.map((line) => line.text).join("\n"));
  const hovers =
    symbols.length > 0 ? await computeHovers(codes.map((code) => ({ code, symbols }))) : [];

  const compiled = await Promise.all(
    frames.map(async (frame, frameIndex) => {
      const code = codes[frameIndex] ?? "";
      const highlighted = await codeToTokens(code, { lang: "typescript", theme: "poimandres" });
      const frameHovers = hovers[frameIndex] ?? [];
      return {
        ...frame,
        docs: frame.docs ?? [],
        code,
        lines: frame.lines.map((line, index) => ({
          id: line.id,
          tokens: attachHovers(
            (highlighted.tokens[index] ?? []).map((token) => ({
              text: token.content,
              color: token.color ?? "#a6accd",
            })),
            frameHovers.filter((hover) => hover.line === index),
          ),
        })),
      };
    }),
  );
  return Schema.decodeUnknownSync(Walkthrough)({ title, frames: compiled });
}
