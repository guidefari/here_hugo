import { codeToTokens } from "shiki";
import { Schema } from "effect";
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
  readonly contract: string;
  readonly lines: ReadonlyArray<SourceLine>;
  readonly focus: ReadonlyArray<string>;
}

export async function compile(title: string, frames: ReadonlyArray<SourceFrame>) {
  const contents = new Map<string, string>();
  const compiled = await Promise.all(
    frames.map(async (frame) => {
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

      const code = frame.lines.map((line) => line.text).join("\n");
      const highlighted = await codeToTokens(code, { lang: "typescript", theme: "solarized-dark" });
      return {
        ...frame,
        code,
        lines: frame.lines.map((line, index) => ({
          id: line.id,
          tokens: (highlighted.tokens[index] ?? []).map((token) => ({
            text: token.content,
            color: token.color ?? "#839496",
          })),
        })),
      };
    }),
  );
  return Schema.decodeUnknownSync(Walkthrough)({ title, frames: compiled });
}
