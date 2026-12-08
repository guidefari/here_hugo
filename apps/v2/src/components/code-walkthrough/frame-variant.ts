import type { Frame } from "./schema";

export function activeFrame(frame: Frame, useVariant: boolean): Frame {
  const variant = frame.variant;
  if (!useVariant || variant === undefined) {
    return frame;
  }
  const { snapshot: _snapshot, pool: _pool, ...base } = frame;
  return {
    ...base,
    filename: variant.filename,
    code: variant.code,
    lines: variant.lines,
    focus: variant.focus,
    references: [],
    ...(variant.snapshot === undefined ? {} : { snapshot: variant.snapshot }),
    ...(variant.pool === undefined ? {} : { pool: variant.pool }),
  };
}
