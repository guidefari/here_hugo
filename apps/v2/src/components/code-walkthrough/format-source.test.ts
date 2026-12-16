import { expect, it } from "vitest";
import { format } from "oxfmt";
import { day01Frames } from "./day-01";
import { day02Frames } from "./day-02";
import { day03Frames } from "./day-03";
import { day04Frames } from "./day-04";
import { formatSource } from "./format-source";

for (const [day, frames] of Object.entries({
  day01Frames,
  day02Frames,
  day03Frames,
  day04Frames,
})) {
  it(`${day}: formats every snippet and preserves its linked lines`, async () => {
    const contents = new Map<string, string>();
    for (const frame of frames) {
      const formatted = await formatSource(frame);
      if (formatted.lines.length === 0) {
        continue;
      }
      const code = formatted.lines.map(({ text }) => text).join("\n");
      const result = await format("walkthrough.ts", code, { printWidth: 80 });
      expect(result.errors, frame.title).toEqual([]);
      expect(result.code.trimEnd(), frame.title).toBe(code);
      expect(await formatSource(formatted), frame.title).toEqual(formatted);
      if (frame.focus.length > 0) {
        expect(formatted.focus.length, frame.title).toBeGreaterThan(0);
      }
      const ids = formatted.lines.map(({ id }) => id);
      expect(new Set(ids).size, frame.title).toBe(ids.length);
      for (const line of formatted.lines) {
        if (contents.has(line.id)) {
          expect(contents.get(line.id), line.id).toBe(line.text);
        }
        contents.set(line.id, line.text);
      }
      const targets = [
        ...formatted.focus,
        ...(formatted.references ?? []).flatMap((reference) => [
          reference.line,
          ...(reference.lines ?? []),
        ]),
        ...Object.values(formatted.run?.blocks ?? {}).flat(),
        ...Object.values(formatted.pool?.focus ?? {}).flat(),
        ...Object.values(formatted.trace?.focus ?? {}).flat(),
        ...(formatted.execution ? [formatted.execution.line] : []),
      ];
      for (const target of targets) {
        expect(ids, `${frame.title}: ${target}`).toContain(target);
      }
    }
  });
}
