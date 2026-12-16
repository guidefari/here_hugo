import type { Frame } from "./schema";

type FrameBuilder = { -readonly [Key in keyof Frame]: Frame[Key] };

export function activeFrame(frame: Frame, useVariant: boolean): Frame {
  const variant = frame.variant;
  if (!useVariant || variant === undefined) {
    return frame;
  }
  const { snapshot: _snapshot, pool: _pool, prose, ...base } = frame;
  const result: FrameBuilder = {
    ...base,
    title: variant.title ?? frame.title,
    filename: variant.filename,
    code: variant.code,
    lines: variant.lines,
    focus: variant.focus,
    explanation: variant.explanation ?? frame.explanation,
    implication: variant.implication ?? frame.implication,
    references: variant.references ?? [],
    links: variant.links ?? frame.links,
  };
  if (variant.explanation === undefined && prose !== undefined) {
    result.prose = prose;
  }
  if (variant.snapshot !== undefined) {
    result.snapshot = variant.snapshot;
  }
  if (variant.pool !== undefined) {
    result.pool = variant.pool;
  }
  return result;
}
