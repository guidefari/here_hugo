import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Schema } from "effect";
import { expect, it } from "vitest";

const pluginPath = new URL("./index.ts", import.meta.url).pathname;
const decodeReport = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({ diagnostics: Schema.Array(Schema.Struct({ code: Schema.String })) }),
  ),
);

function lintFixture(code: string) {
  const dir = mkdtempSync(join(tmpdir(), "perf-slop-"));
  try {
    const configPath = join(dir, ".oxlintrc.json");
    const filePath = join(dir, "sample.ts");
    writeFileSync(
      configPath,
      JSON.stringify({
        jsPlugins: [{ name: "perf-slop", specifier: pluginPath }],
        rules: {
          "perf-slop/no-sort-before-filter": "error",
          "perf-slop/no-loop-accumulator-copy": "error",
          "perf-slop/no-query-selector-all-in-event-listener": "error",
          "perf-slop/no-spread-search-in-loop": "error",
          "perf-slop/no-intl-constructor-in-loop": "error",
        },
      }),
    );
    writeFileSync(filePath, code);
    const result = Bun.spawnSync(
      ["bun", "x", "--no-install", "oxlint", "-c", configPath, "--format=json", filePath],
      { stdout: "pipe", stderr: "pipe" },
    );
    const parsed = decodeReport(result.stdout.toString());
    return parsed.diagnostics.map((d) => d.code);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

it("flags all five anti-slop performance patterns", () => {
  const codes = lintFixture(`
export function bad(items: Array<{ id: number; name: string }>, map: Map<string, Array<number>>, el: HTMLElement) {
  const a = items.sort((x, y) => x.id - y.id).filter((x) => x.id > 0);
  let out: Array<number> = [];
  for (const item of items) {
    out = [...out, item.id];
    map.set(item.name, [...(map.get(item.name) ?? []), item.id]);
    const hit = [...map.values()].find((v) => v.length > 0);
    const fmt = new Intl.DateTimeFormat("en-GB");
    console.log(hit, fmt.format(item.id));
  }
  el.addEventListener("click", (ev) => {
    for (const node of el.querySelectorAll("a")) {
      if (node === ev.target) return;
    }
  });
  return [a, out];
}
`);
  expect(codes).toEqual([
    "perf-slop(no-sort-before-filter)",
    "perf-slop(no-loop-accumulator-copy)",
    "perf-slop(no-loop-accumulator-copy)",
    "perf-slop(no-spread-search-in-loop)",
    "perf-slop(no-intl-constructor-in-loop)",
    "perf-slop(no-query-selector-all-in-event-listener)",
  ]);
});

it("allows clean idiomatic code without false positives", () => {
  const codes = lintFixture(`
const fmt = new Intl.DateTimeFormat("en-GB");
export function good(items: Array<{ id: number; name: string }>, map: Map<string, Array<number>>, el: HTMLElement) {
  const a = items.filter((x) => x.id > 0).sort((x, y) => x.id - y.id);
  const byIndex = items.sort((x, y) => x.id - y.id).filter((_, index) => index < 5);
  const out: Array<number> = [];
  for (const item of items) {
    out.push(item.id);
    const list = map.get(item.name) ?? [];
    list.push(item.id);
    map.set(item.name, list);
    fmt.format(item.id);
  }
  el.addEventListener("click", (ev) => {
    if (ev.target && "tagName" in ev.target) return;
  });
  return [a, byIndex, out];
}
`);
  expect(codes).toEqual([]);
});
