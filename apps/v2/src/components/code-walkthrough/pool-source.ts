import type { Frame } from "./schema";

export function poolSource(frame: Frame, concurrency: number | undefined): Frame {
  if (frame.pool?.implementation !== "effect" || concurrency === undefined) {
    return frame;
  }
  const lines = frame.lines.map((line) => {
    const text = line.tokens.map((token) => token.text).join("");
    if (!/^\s*concurrency: \d+,?$/u.test(text)) {
      return line;
    }
    return {
      ...line,
      tokens: line.tokens.map((token) =>
        /^\d+$/u.test(token.text) ? { ...token, text: String(concurrency) } : token,
      ),
    };
  });
  return {
    ...frame,
    lines,
    code: lines.map((line) => line.tokens.map((token) => token.text).join("")).join("\n"),
  };
}
