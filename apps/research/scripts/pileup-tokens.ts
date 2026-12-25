import { Effect } from "effect";
import type { HoverEntry, Line, ProseReference } from "@here/annotated-code";
import { computeHovers, highlightLines } from "@here/annotated-code/compiler";
import type { Hover } from "@here/annotated-code/compiler";
import { PILEUP_HOVER_SYMBOLS, pileupScenarios } from "../src/pileup/scenarios";

export type CompiledPileupVariant = {
  readonly lines: ReadonlyArray<Line>;
  readonly references: ReadonlyArray<ProseReference>;
};

export type CompiledPileupBundle = {
  readonly variants: Record<string, CompiledPileupVariant>;
  readonly hovers: Record<string, HoverEntry>;
};

const PILEUP_AMBIENT = `
/** Force a full garbage collection pass (Node --expose-gc or Bun.gc(true)). */
declare function gc(): void;

interface Window {
  closedPanels: Array<ChildNode | null>;
}

declare const cdp: {
  send(method: "HeapProfiler.collectGarbage"): Promise<void>;
};

declare const page: {
  metrics(): Promise<{ Nodes: number }>;
};
`;

function typecheckableCode(code: string): string {
  return code
    .replace(
      "const refs = [];",
      "const refs: Array<WeakRef<{ i: number; rows: Array<unknown> }>> = [];",
    )
    .replace(
      "const cache = new Map();",
      "const cache = new Map<string, { i: number; rows: Array<unknown> }>();",
    )
    .replace("const notes = new WeakMap();", "const notes = new WeakMap<object, string>();")
    .replace("const handlers = [];", "const handlers: Array<() => string> = [];")
    .replace(
      "const labelOnly = (text) => () => text;",
      "const labelOnly = (text: string) => () => text;",
    )
    .replace(
      "if (cache.size > 10) cache.delete(cache.keys().next().value);",
      "if (cache.size > 10) cache.delete(cache.keys().next().value ?? '');",
    );
}

function adjustHoverColumns(
  originalLine: string,
  checkedLine: string,
  hovers: ReadonlyArray<Hover>,
  lineIndex: number,
): ReadonlyArray<Hover> {
  if (originalLine === checkedLine) {
    return hovers;
  }
  return hovers.map((hover) => {
    const symbol = checkedLine.slice(hover.start, hover.end);
    const col = originalLine.indexOf(symbol);
    if (col === -1) {
      return hover;
    }
    return { ...hover, line: lineIndex, start: col, end: col + symbol.length };
  });
}

function toHoverEntry(hover: Hover): HoverEntry {
  const signature = hover.signature ?? hover.type;
  if (hover.summary !== undefined && hover.mdnUrl !== undefined) {
    return { signature, summary: hover.summary, mdnUrl: hover.mdnUrl };
  }
  if (hover.summary !== undefined) {
    return { signature, summary: hover.summary };
  }
  if (hover.mdnUrl !== undefined) {
    return { signature, mdnUrl: hover.mdnUrl };
  }
  return { signature };
}

export async function compilePileupLab(): Promise<CompiledPileupBundle> {
  const flat: Array<{
    readonly key: string;
    readonly originalLines: ReadonlyArray<{ readonly id: string; readonly text: string }>;
    readonly checkedLines: ReadonlyArray<string>;
    readonly references: ReadonlyArray<{
      readonly text: string;
      readonly line: string;
      readonly symbol: string;
      readonly note?: string;
      readonly lines?: ReadonlyArray<string>;
    }>;
  }> = [];

  for (const scenario of pileupScenarios) {
    for (const variant of scenario.variants) {
      const checkedLines = variant.lines.map((line) => typecheckableCode(line.text));
      flat.push({
        key: `${scenario.id}:${variant.id}`,
        originalLines: variant.lines,
        checkedLines,
        references: variant.references,
      });
    }
  }

  const allHovers = await Effect.runPromise(
    computeHovers(
      flat.map((entry) => ({
        code: entry.checkedLines.join("\n"),
        symbols: PILEUP_HOVER_SYMBOLS,
      })),
      { ambient: PILEUP_AMBIENT, includeStdlibDocs: true },
    ),
  );

  // Deduplicate rich hover entries into a separate lazy-loadable dictionary
  // keyed by short ids (`h0`, `h1`, ...), keeping the main token payload tiny.
  const hoverIdByJson = new Map<string, string>();
  const hoverDict: Record<string, HoverEntry> = {};
  const internHover = (hover: Hover): string => {
    const entry = toHoverEntry(hover);
    const serialized = JSON.stringify(entry);
    const existing = hoverIdByJson.get(serialized);
    if (existing !== undefined) {
      return existing;
    }
    const id = `h${hoverIdByJson.size}`;
    hoverIdByJson.set(serialized, id);
    hoverDict[id] = entry;
    return id;
  };

  const variants: Record<string, CompiledPileupVariant> = {};
  for (const [index, entry] of flat.entries()) {
    const rawHovers = allHovers[index] ?? [];
    const adjustedHovers = entry.originalLines.flatMap((line, lineIndex) =>
      adjustHoverColumns(
        line.text,
        entry.checkedLines[lineIndex] ?? line.text,
        rawHovers.filter((hover) => hover.line === lineIndex),
        lineIndex,
      ).map((hover) => ({ ...hover, type: internHover(hover) })),
    );
    const lines = await highlightLines(entry.originalLines, adjustedHovers, { lang: "javascript" });
    const references: Array<ProseReference> = [];
    for (const ref of entry.references) {
      const line = lines.find((candidate) => candidate.id === ref.line);
      const tokenIndex =
        line?.tokens.findIndex((token) => token.text === ref.symbol && token.hover !== undefined) ??
        -1;
      if (tokenIndex < 0) {
        throw new Error(`Missing compiler hover for ${ref.symbol} on ${ref.line} in ${entry.key}`);
      }
      const key = `${ref.line}:${tokenIndex}`;
      if (ref.note !== undefined && ref.lines !== undefined) {
        references.push({ text: ref.text, key, note: ref.note, lines: ref.lines });
      } else if (ref.note !== undefined) {
        references.push({ text: ref.text, key, note: ref.note });
      } else if (ref.lines !== undefined) {
        references.push({ text: ref.text, key, lines: ref.lines });
      } else {
        references.push({ text: ref.text, key });
      }
    }
    variants[entry.key] = { lines, references };
  }

  return { variants, hovers: hoverDict };
}
