import { createHash } from "node:crypto";
import { format } from "oxfmt";
import type { SourceFrame, SourceLine } from "./compile";

const significant = (character: string) => !/[\s;,'"]/u.test(character);
const canonical = (text: string) => [...text].filter(significant).join("");

export async function formatSource(frame: SourceFrame): Promise<SourceFrame> {
  if (frame.lines.length === 0) return frame;
  const source = frame.lines.map(({ text }) => text).join("\n");
  const result = await format("walkthrough.ts", source, { printWidth: 80 });
  if (result.errors.length > 0) {
    throw new Error(`Cannot format ${frame.title}: ${JSON.stringify(result.errors)}`);
  }
  const output = result.code.trimEnd().split("\n");
  if (output.join("\n") === source) return frame;

  const characters = frame.lines.flatMap((line) =>
    [...line.text].filter(significant).map((character) => ({ character, id: line.id })),
  );
  const targets = new Map<string, Array<string>>();
  const occurrences = new Map<string, number>();
  let position = 0;
  const lines: Array<SourceLine> = output.map((text) => {
    const origins = new Set<string>();
    for (const character of [...text].filter(significant)) {
      const original = characters[position++];
      if (original?.character !== character) {
        throw new Error(`Formatting changed tokens in ${frame.title}; use a file-backed source`);
      }
      origins.add(original.id);
    }
    const anchor = [...origins][0] ?? characters[position]?.id ?? frame.lines.at(-1)?.id ?? "empty";
    const original = frame.lines.find(({ id }) => id === anchor);
    const hash = createHash("sha256").update(`${anchor}\n${text}`).digest("hex").slice(0, 12);
    const base =
      original !== undefined && canonical(original.text) === canonical(text)
        ? anchor
        : `${anchor}:formatted:${hash}`;
    const occurrence = occurrences.get(base) ?? 0;
    occurrences.set(base, occurrence + 1);
    const id = occurrence === 0 ? base : `${base}:${occurrence}`;
    for (const origin of origins) {
      const ids = targets.get(origin) ?? [];
      ids.push(id);
      targets.set(origin, ids);
    }
    return { id, text };
  });
  if (position !== characters.length) {
    throw new Error(`Formatting dropped tokens in ${frame.title}`);
  }
  const remap = (ids: ReadonlyArray<string>) => [
    ...new Set(ids.flatMap((id) => targets.get(id) ?? [])),
  ];
  const remapBlocks = (blocks: Readonly<Record<string, ReadonlyArray<string>>>) =>
    Object.fromEntries(Object.entries(blocks).map(([key, ids]) => [key, remap(ids)]));
  const references = frame.references?.map((reference) => {
    const candidates = remap([reference.line]);
    const line = lines.find(
      ({ id, text }) => candidates.includes(id) && text.includes(reference.symbol),
    );
    if (!line) throw new Error(`Missing compiler hover for ${reference.symbol} in ${frame.title}`);
    return {
      ...reference,
      line: line.id,
      ...(reference.lines === undefined ? {} : { lines: remap(reference.lines) }),
    };
  });
  const run = frame.run;
  return {
    ...frame,
    lines,
    focus: remap(frame.focus),
    ...(references === undefined ? {} : { references }),
    ...(run === undefined
      ? {}
      : {
          run: {
            ...run,
            blocks: {
              request: remap(run.blocks.request),
              wait: remap(run.blocks.wait),
              cancelled: remap(run.blocks.cancelled),
              completed: remap(run.blocks.completed),
              ...(run.blocks.response === undefined
                ? {}
                : { response: remap(run.blocks.response) }),
              ...(run.blocks.rejected === undefined
                ? {}
                : { rejected: remap(run.blocks.rejected) }),
              ...(run.blocks.failed === undefined ? {} : { failed: remap(run.blocks.failed) }),
            },
          },
        }),
    ...(frame.pool === undefined
      ? {}
      : { pool: { ...frame.pool, focus: remapBlocks(frame.pool.focus) } }),
    ...(frame.trace === undefined
      ? {}
      : { trace: { ...frame.trace, focus: remapBlocks(frame.trace.focus) } }),
  };
}
