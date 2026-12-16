import dark from "@pierre/theme/pierre-dark";
import light from "@pierre/theme/pierre-light";
import { codeToTokens } from "shiki";
import type { ThemeRegistration } from "shiki";
import { Effect, Schema } from "effect";
import { computeHovers } from "./hover-types";
import type { Hover } from "./hover-types";
import { Walkthrough } from "./schema";
import type { LiveRun } from "./schema";
import type { TraceScenarioId } from "../cancellation-demo/composition";
import type { PoolRun } from "./pool-state";
import { findSnapshot } from "./snapshots";
import { formatSource } from "./format-source";

export interface SourceLine {
  readonly id: string;
  readonly text: string;
}

export interface SourceFrame {
  readonly title: string;
  readonly technology?: "typescript" | "effect";
  readonly filename: string;
  readonly explanation: string;
  readonly implication: string;
  readonly points?: ReadonlyArray<string>;
  readonly group?: string;
  readonly section?: string;
  readonly links?: ReadonlyArray<
    | { readonly text: string; readonly target: string }
    | { readonly text: string; readonly href: string }
  >;
  readonly references?: ReadonlyArray<{
    readonly text: string;
    readonly line: string;
    readonly symbol: string;
    readonly note?: string;
    readonly lines?: ReadonlyArray<string>;
  }>;
  readonly prose?: ReadonlyArray<{ readonly id: string; readonly text: string }>;
  readonly figure?: {
    readonly src: string;
    readonly alt: string;
    readonly width: number;
    readonly height: number;
    readonly caption?: string;
  };
  readonly docs?: ReadonlyArray<{
    readonly label: string;
    readonly href: string;
    readonly icon?: string;
    readonly description?: string;
  }>;
  readonly lines: ReadonlyArray<SourceLine>;
  readonly focus: ReadonlyArray<string>;
  readonly snapshot?: string;
  readonly run?: LiveRun;
  readonly pool?: PoolRun;
  readonly variant?: {
    readonly primaryLabel: string;
    readonly label: string;
    readonly title?: string;
    readonly filename: string;
    readonly lines: ReadonlyArray<SourceLine>;
    readonly focus: ReadonlyArray<string>;
    readonly snapshot?: string;
    readonly pool?: PoolRun;
    readonly explanation?: string;
    readonly implication?: string;
    readonly references?: SourceFrame["references"];
    readonly links?: SourceFrame["links"];
  };
  readonly trace?: {
    readonly scenario: TraceScenarioId;
    readonly focus: Readonly<Record<string, ReadonlyArray<string>>>;
  };
}

function shikiTheme(theme: typeof dark): ThemeRegistration {
  return {
    name: theme.name,
    type: theme.type,
    colors: { ...theme.colors },
    tokenColors: theme.tokenColors.map(({ scope, settings }) =>
      scope === undefined
        ? { settings: { ...settings } }
        : { scope: typeof scope === "string" ? scope : [...scope], settings: { ...settings } },
    ),
  };
}

const themes = { light: shikiTheme(light), dark: shikiTheme(dark) };

interface TokenColors {
  readonly light: string;
  readonly dark: string;
}

interface CompiledToken extends TokenColors {
  readonly text: string;
  readonly hover?: string;
}

interface CompiledReference {
  readonly key: string;
  note?: string;
  lines?: ReadonlyArray<string>;
}

type SourceFrameBuilder = { -readonly [Key in keyof SourceFrame]: SourceFrame[Key] };

interface CompiledVariant {
  primaryLabel: string;
  label: string;
  title?: string;
  filename: string | undefined;
  code: string | undefined;
  lines: ReadonlyArray<{ id: string; tokens: ReadonlyArray<CompiledToken> }> | undefined;
  focus: ReadonlyArray<string> | undefined;
  snapshot: string | undefined;
  pool: PoolRun | undefined;
  explanation?: string;
  implication?: string;
  references?: ReadonlyArray<{ text: string } & CompiledReference>;
  links?: ReadonlyArray<{ text: string; href: string }>;
}

class FrameFailure extends Schema.TaggedError<FrameFailure>()("FrameFailure", {
  message: Schema.String,
}) {}

class HighlightFailure extends Schema.TaggedError<HighlightFailure>()("HighlightFailure", {
  message: Schema.String,
  cause: Schema.Unknown,
}) {}

const validate = Effect.fnUntraced(function* (frames: ReadonlyArray<SourceFrame>) {
  const contents = new Map<string, string>();
  const paragraphs = new Map<string, string>();
  for (const frame of frames) {
    const prose = [
      frame.explanation,
      frame.implication,
      ...(frame.prose ?? []).map(({ text }) => text),
    ];
    for (const reference of frame.references ?? []) {
      if (
        !reference.text ||
        !reference.symbol ||
        !prose.some((text) => text.includes(reference.text))
      ) {
        return yield* new FrameFailure({
          message: `Missing prose reference ${reference.text} in ${frame.title}`,
        });
      }
      if (!frame.lines.some(({ id }) => id === reference.line)) {
        return yield* new FrameFailure({
          message: `Missing prose reference line ${reference.line} in ${frame.title}`,
        });
      }
    }
    const paragraphIds = new Set<string>();
    for (const paragraph of frame.prose ?? []) {
      if (paragraphIds.has(paragraph.id)) {
        return yield* new FrameFailure({
          message: `Duplicate paragraph ${paragraph.id} in ${frame.title}`,
        });
      }
      if (paragraphs.has(paragraph.id) && paragraphs.get(paragraph.id) !== paragraph.text) {
        return yield* new FrameFailure({
          message: `Paragraph ${paragraph.id} changes text; give the replacement a new id`,
        });
      }
      paragraphIds.add(paragraph.id);
      paragraphs.set(paragraph.id, paragraph.text);
    }
    const ids = new Set<string>();
    for (const line of frame.lines) {
      if (ids.has(line.id)) {
        return yield* new FrameFailure({ message: `Duplicate line ${line.id} in ${frame.title}` });
      }
      if (contents.has(line.id) && contents.get(line.id) !== line.text) {
        return yield* new FrameFailure({
          message: `Line ${line.id} changes text; give the replacement a new id`,
        });
      }
      ids.add(line.id);
      contents.set(line.id, line.text);
    }
    for (const id of frame.focus) {
      if (!ids.has(id)) {
        return yield* new FrameFailure({ message: `Missing focus target ${id} in ${frame.title}` });
      }
    }
    for (const [phase, block] of Object.entries(frame.run?.blocks ?? {})) {
      if (block === undefined) {
        continue;
      }
      if (block.length === 0 || block.some((id) => !ids.has(id))) {
        return yield* new FrameFailure({
          message: `Run block ${phase} must name lines in ${frame.title}`,
        });
      }
    }
    for (const [lane, block] of Object.entries(frame.trace?.focus ?? {})) {
      if (block.length === 0 || block.some((id) => !ids.has(id))) {
        return yield* new FrameFailure({
          message: `Trace focus ${lane} must name lines in ${frame.title}`,
        });
      }
    }
    for (const [stage, block] of Object.entries(frame.pool?.focus ?? {})) {
      if (block.length === 0 || block.some((id) => !ids.has(id))) {
        return yield* new FrameFailure({
          message: `Pool focus ${stage} must name lines in ${frame.title}`,
        });
      }
    }
  }
});

export function attachHovers(
  tokens: ReadonlyArray<TokenColors & { readonly text: string }>,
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

function variantFrame(frame: SourceFrame): ReadonlyArray<SourceFrame> {
  const variant = frame.variant;
  if (variant === undefined) {
    return [];
  }
  const result: SourceFrameBuilder = {
    title: `${frame.title} · ${variant.label}`,
    filename: variant.filename,
    explanation: variant.explanation ?? frame.explanation,
    implication: variant.implication ?? frame.implication,
    lines: variant.lines,
    focus: variant.focus,
  };
  if (variant.references !== undefined) {
    result.references = variant.references;
  }
  if (variant.links !== undefined) {
    result.links = variant.links;
  }
  if (frame.technology !== undefined) {
    result.technology = frame.technology;
  }
  if (variant.snapshot !== undefined) {
    result.snapshot = variant.snapshot;
  }
  if (variant.pool !== undefined) {
    result.pool = variant.pool;
  }
  return [result];
}

const compileFrames = Effect.fn("Walkthrough.compile")(function* (
  title: string,
  authored: ReadonlyArray<SourceFrame>,
  symbols: ReadonlyArray<string> = [],
  shared: ReadonlyMap<string, string> = new Map(),
) {
  const sourceFrames = [
    ...authored.map(({ variant: _variant, ...frame }) => frame),
    ...authored.flatMap(variantFrame),
  ];
  yield* validate(sourceFrames);
  const frames = yield* Effect.tryPromise({
    try: () => Promise.all(sourceFrames.map(formatSource)),
    catch: (cause) =>
      new HighlightFailure({
        message: cause instanceof Error ? cause.message : "Could not format walkthrough code",
        cause,
      }),
  });
  yield* validate(frames);
  const codes = frames.map((frame) => frame.lines.map((line) => line.text).join("\n"));
  const hoverSymbols = [
    ...new Set([
      ...symbols,
      ...frames.flatMap((frame) => (frame.references ?? []).map(({ symbol }) => symbol)),
    ]),
  ];
  const hovers = yield* computeHovers(
    codes.map((code, index) => {
      const frame = frames[index];
      const snapshot = frame?.snapshot ? findSnapshot(frame.snapshot) : undefined;
      const source =
        snapshot && frame && frame.filename in snapshot.files
          ? { filename: frame.filename, files: snapshot.files }
          : undefined;
      return source ? { code, symbols: hoverSymbols, source } : { code, symbols: hoverSymbols };
    }),
    undefined,
    shared,
  );

  const compiled = yield* Effect.forEach(
    frames,
    (frame, frameIndex) =>
      Effect.gen(function* () {
        const code = codes[frameIndex] ?? "";
        const highlighted = yield* Effect.tryPromise({
          try: () =>
            codeToTokens(code, {
              lang: "typescript",
              themes,
              defaultColor: false,
            }),
          catch: (cause) =>
            new HighlightFailure({ message: `Could not highlight ${frame.title}`, cause }),
        });
        const frameHovers = hovers[frameIndex] ?? [];
        const lines = frame.lines.map((line, index) => ({
          id: line.id,
          tokens: attachHovers(
            (highlighted.tokens[index] ?? []).map((token) => ({
              text: token.content,
              light: token.htmlStyle?.["--shiki-light"] ?? light.colors["editor.foreground"] ?? "",
              dark: token.htmlStyle?.["--shiki-dark"] ?? dark.colors["editor.foreground"] ?? "",
            })),
            frameHovers.filter((hover) => hover.line === index),
          ),
        }));
        const references = new Map<string, CompiledReference>();
        for (const reference of frame.references ?? []) {
          const line = lines.find(({ id }) => id === reference.line);
          const tokenIndex =
            line?.tokens.findIndex(
              (token) => token.text === reference.symbol && token.hover !== undefined,
            ) ?? -1;
          if (tokenIndex < 0) {
            return yield* new FrameFailure({
              message: `Missing compiler hover for ${reference.symbol} on ${reference.line}`,
            });
          }
          const key = `${reference.line}:${tokenIndex}`;
          if (references.has(reference.text) && references.get(reference.text)?.key !== key) {
            return yield* new FrameFailure({
              message: `Ambiguous prose reference ${reference.text} in ${frame.title}`,
            });
          }
          if (reference.lines?.some((id) => !lines.some((entry) => entry.id === id))) {
            return yield* new FrameFailure({
              message: `Unknown line in prose reference ${reference.text} in ${frame.title}`,
            });
          }
          const target: CompiledReference = { key };
          if (reference.note !== undefined) {
            target.note = reference.note;
          }
          if (reference.lines !== undefined) {
            target.lines = reference.lines;
          }
          references.set(reference.text, target);
        }
        const links = [];
        for (const link of frame.links ?? []) {
          if ("href" in link) {
            if (
              !link.text ||
              ![
                frame.explanation,
                frame.implication,
                ...(frame.prose ?? []).map(({ text }) => text),
              ].some((text) => text.includes(link.text)) ||
              !(
                link.href.startsWith("/play/?") ||
                (URL.canParse(link.href) && new URL(link.href).protocol === "https:")
              )
            ) {
              return yield* new FrameFailure({
                message: `Invalid external link ${link.text} to ${link.href}`,
              });
            }
            links.push({ text: link.text, href: link.href });
            continue;
          }
          const targets = frames.flatMap((entry, index) =>
            entry.title === link.target ? [index] : [],
          );
          const [target] = targets;
          const prose = [
            frame.explanation,
            frame.implication,
            ...(frame.prose ?? []).map(({ text }) => text),
          ];
          if (
            target === undefined ||
            targets.length !== 1 ||
            !link.text ||
            !prose.some((text) => text.includes(link.text))
          ) {
            return yield* new FrameFailure({
              message: `Invalid step link ${link.text} to ${link.target}`,
            });
          }
          links.push({ text: link.text, href: `?step=${target + 1}` });
        }
        if (frame.snapshot !== undefined && findSnapshot(frame.snapshot) === undefined) {
          return yield* new FrameFailure({ message: `Unknown snapshot ${frame.snapshot}` });
        }
        return {
          ...frame,
          docs: frame.docs ?? [],
          code,
          lines,
          references: [...references].map(([text, value]) => ({ text, ...value })),
          links,
        };
      }),
    { concurrency: "unbounded" },
  );
  let extra = authored.length;
  const folded = authored.map((source, index) => {
    const frame = compiled[index];
    const variant = source.variant;
    if (variant === undefined || frame === undefined) {
      return frame;
    }
    const alternative = compiled[extra];
    extra += 1;
    const compiledVariant: CompiledVariant = {
      primaryLabel: variant.primaryLabel,
      label: variant.label,
      filename: alternative?.filename,
      code: alternative?.code,
      lines: alternative?.lines,
      focus: alternative?.focus,
      snapshot: alternative?.snapshot,
      pool: alternative?.pool,
    };
    if (variant.title !== undefined) {
      compiledVariant.title = variant.title;
    }
    if (variant.explanation !== undefined && alternative !== undefined) {
      compiledVariant.explanation = alternative.explanation;
    }
    if (variant.implication !== undefined && alternative !== undefined) {
      compiledVariant.implication = alternative.implication;
    }
    if (variant.references !== undefined && alternative !== undefined) {
      compiledVariant.references = alternative.references;
    }
    if (variant.links !== undefined && alternative !== undefined) {
      compiledVariant.links = alternative.links;
    }
    return {
      ...frame,
      variant: compiledVariant,
    };
  });
  return yield* Schema.decodeUnknownEffect(Walkthrough)({ title, frames: folded });
});

export function compile(
  title: string,
  frames: ReadonlyArray<SourceFrame>,
  symbols: ReadonlyArray<string> = [],
  shared: ReadonlyMap<string, string> = new Map(),
) {
  return Effect.runPromise(compileFrames(title, frames, symbols, shared));
}
