import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";

const root = new URL("./", import.meta.url);
const files = readdirSync(root);
const read = (name: string) => readFileSync(new URL(name, root), "utf8");
const using = (pattern: RegExp, extension: string) =>
  files
    .filter((name) => name.endsWith(extension) && !name.endsWith(".test.ts"))
    .filter((name) => pattern.test(read(name)));

it.each([
  {
    part: "page titles",
    pattern: /\bh\.h1\b/,
    owners: ["App.ts", "NowView.ts", "PageHeader.ts", "Shelf.ts"],
  },
  { part: "section tabs", pattern: /class\("divider"\)/, owners: ["PageSection.ts"] },
  { part: "cover tiles", pattern: /class\("tile"\)/, owners: ["CoverTile.ts"] },
  { part: "song rows", pattern: /log-row/, owners: ["LogRow.ts"] },
  { part: "status notices", pattern: /class\(`notice /, owners: ["Notice.ts"] },
  { part: "load-more buttons", pattern: /show-more/, owners: ["Notice.ts"] },
])("draws $part only through the shared component", ({ pattern, owners }) => {
  expect(using(pattern, ".ts").filter((name) => name !== "ListeningDashboard.ts")).toEqual(owners);
});

it.each([
  { part: "music links", pattern: /\[href\^="#\//, owners: ["ui.css"] },
  { part: "page headers", pattern: /\.page-(?:header|text|credit|meta|note)/, owners: ["ui.css"] },
  { part: "tile captions", pattern: /\.tile-(?:meta|rank|extra)/, owners: ["ui.css"] },
  { part: "row columns", pattern: /--col-cover/, owners: ["song-row.css"] },
])("styles $part in one stylesheet", ({ pattern, owners }) => {
  expect(using(pattern, ".css")).toEqual(owners);
});
