import streamSource from "./snapshots/day-03/20-stream-rows/import-export.ts?raw";
import streamSimulate from "./snapshots/day-03/20-stream-rows/simulate.ts?raw";
import streamErrors from "./snapshots/day-03/20-stream-rows/errors.ts?raw";
import pageSource from "./snapshots/day-03/21-named-loads/product-page.ts?raw";
import pageSimulate from "./snapshots/day-03/21-named-loads/simulate.ts?raw";
import weightedSource from "./snapshots/day-03/22-weighted-imports/weighted-imports.ts?raw";
import weightedSimulate from "./snapshots/day-03/22-weighted-imports/simulate.ts?raw";
import type { SourceFrame, SourceLine } from "./compile";

const sourceLines = (prefix: string, source: string, shared: string): ReadonlyArray<SourceLine> =>
  source
    .replaceAll('"./simulate.ts"', `"../shared/${shared}"`)
    .replaceAll('"./errors.ts"', '"../shared/export-errors"')
    .trimEnd()
    .split("\n")
    .map((text, index) => ({ id: `${prefix}-${index}`, text }));

const stream = sourceLines("shape-stream", streamSource, "export-rows");
const page = sourceLines("shape-page", pageSource, "page-services");
const weighted = sourceLines("shape-weighted", weightedSource, "supplier-capacity");

const find = (lines: ReadonlyArray<SourceLine>, ...texts: ReadonlyArray<string>) =>
  lines.flatMap((line) => (texts.some((text) => line.text.includes(text)) ? [line.id] : []));
const lineOf = (lines: ReadonlyArray<SourceLine>, text: string) =>
  lines.find((line) => line.text.includes(text))?.id ?? text;
const api = (module: string, symbol: string, description: string) => ({
  label: `${module}.${symbol}`,
  href: `https://effect.website/docs/v4/api/effect/${module}/#${symbol}`,
  icon: "/walkthrough/effect.svg",
  description,
});

export const day03ShapeSharedFiles: ReadonlyMap<string, string> = new Map([
  ["export-rows.ts", streamSimulate],
  ["export-errors.ts", streamErrors],
  ["page-services.ts", pageSimulate],
  ["supplier-capacity.ts", weightedSimulate],
]);

export const day03ShapeHoverSymbols = [
  "Stream",
  "fromAsyncIterable",
  "mapEffect",
  "runDrain",
  "readExport",
  "importRow",
  "importExport",
  "loadProductPage",
  "getProduct",
  "getStock",
  "getReviews",
  "Semaphore",
  "withPermits",
  "capacity",
  "cost",
  "importAll",
  "importProduct",
];

const section = "More examples";

export const day03ShapeFrames: ReadonlyArray<SourceFrame> = [
  {
    section,
    title: "More examples",
    filename: "",
    explanation:
      "Rows may arrive from a file instead of a list. A page may need data from several services. Some imports may use more of the supplier's capacity than others.",
    implication: "The limit changes, but we still use Effect's built-in tools to run the work.",
    lines: [],
    focus: [],
  },
  {
    snapshot: "day-03/20-stream-rows",
    section,
    title: "Import rows as the export arrives",
    filename: "effect/import-export.ts",
    explanation:
      "A supplier sends a 5,000-row CSV file. Loading it all before importing wastes memory. `Stream.fromAsyncIterable` reads it one row at a time.",
    implication:
      "When three imports are busy, reading waits. That's backpressure. `Stream.mapEffect` handles it with `concurrency: 3`. Cancelling also stops the reader. The demo uses 12 rows.",
    docs: [
      api("Stream", "mapEffect", "Concurrency for a stream of work"),
      api("Stream", "fromAsyncIterable", "Read an async iterator as a stream"),
    ],
    references: [
      {
        text: "Stream.fromAsyncIterable",
        line: lineOf(stream, "Stream.fromAsyncIterable"),
        symbol: "fromAsyncIterable",
        note: "Turns the file reader into a stream. The second argument names the error if reading fails.",
      },
      {
        text: "concurrency: 3",
        line: lineOf(stream, "concurrency: 3"),
        symbol: "mapEffect",
        note: "At most three importRow Effects run at once. The stream pulls another row when one finishes.",
      },
    ],
    lines: stream,
    focus: find(stream, "Stream.fromAsyncIterable", "readExport(file)", "Stream.mapEffect"),
  },
  {
    snapshot: "day-03/21-named-loads",
    section,
    group: "named-loads",
    title: "Load a page's three parts, two at a time",
    filename: "effect/product-page.ts",
    explanation:
      "A product page needs the product, its stock level and its reviews. Each comes from a different service and has a different type. Run two requests at a time.",
    implication:
      "`Effect.all` returns `{ product, stock, reviews }` with each type preserved. `concurrency: 2` sets the limit. `Promise.all` has no limit option, so we'd need a limiter as well.",
    docs: [api("Effect", "all", "Run a struct or tuple of Effects with a limit")],
    references: [
      {
        text: "concurrency: 2",
        line: lineOf(page, "Effect.all("),
        symbol: "all",
        note: "At most two loads run at once. The third starts when one finishes.",
      },
    ],
    lines: page,
    focus: find(
      page,
      "Effect.all(",
      "product: getProduct",
      "stock: getStock",
      "reviews: getReviews",
      "concurrency: 2",
    ),
  },
  {
    snapshot: "day-03/21-named-loads",
    section,
    group: "named-loads",
    title: "Scenario: the stock service fails while the product loads",
    filename: "effect/product-page.ts",
    explanation:
      "Page 7's stock request fails after 0.15s. The product is still loading and reviews haven't started.",
    implication: "`Effect.all` waits for the product load to stop, then reports the stock error.",
    points: ["Stock: failed", "Product: interrupted", "Reviews: never started"],
    lines: page,
    focus: find(page, "stock: getStock", "Effect.all("),
  },
  {
    snapshot: "day-03/22-weighted-imports",
    section,
    title: "Charge gallery products two units",
    filename: "effect/weighted-imports.ts",
    explanation:
      "The supplier allows 4 units of work at once. A plain product uses 1; a gallery uses 2 because its images take more work. Four gallery imports would use 8 units, so a count of products isn't enough.",
    implication:
      "`Semaphore.make(4)` tracks the limit. `Semaphore.withPermits` takes the units an import needs and returns them after success, failure or cancellation. Small imports can keep taking one free unit while a gallery waits for two.",
    docs: [
      api("Semaphore", "withPermits", "Take several permits around an Effect"),
      api("Semaphore", "make", "Create a semaphore with a number of permits"),
    ],
    references: [
      {
        text: "Semaphore.make(4)",
        line: lineOf(weighted, "Semaphore.make(4)"),
        symbol: "Semaphore",
        note: "A semaphore with 4 permits: the supplier's 4 units.",
      },
      {
        text: "Semaphore.withPermits",
        line: lineOf(weighted, "Semaphore.withPermits"),
        symbol: "withPermits",
        note: "Waits for this many free permits, runs the import, then releases them.",
      },
    ],
    lines: weighted,
    focus: find(
      weighted,
      "const cost",
      "Semaphore.make(4)",
      "Semaphore.withPermits",
      '"unbounded"',
    ),
  },
];
