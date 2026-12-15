import type { Frame } from "./schema";

export function activeFrame(frame: Frame, useVariant: boolean): Frame {
  const variant = frame.variant;
  if (!useVariant || variant === undefined) {
    return frame;
  }
  const { snapshot: _snapshot, pool: _pool, prose, ...base } = frame;
  return {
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
    ...(variant.explanation === undefined && prose !== undefined ? { prose } : {}),
    ...(variant.snapshot === undefined ? {} : { snapshot: variant.snapshot }),
    ...(variant.pool === undefined ? {} : { pool: variant.pool }),
  };
}
