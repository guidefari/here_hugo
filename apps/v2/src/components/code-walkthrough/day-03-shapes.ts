import streamSource from "./snapshots/day-03/20-stream-rows/src/exports/import-export.ts?raw";
import pageSource from "./snapshots/day-03/21-named-loads/src/product-page/load-product-page.ts?raw";
import weightedSource from "./snapshots/day-03/22-weighted-imports/src/products/weighted-imports.ts?raw";
import type { SourceFrame, SourceLine } from "./compile";

const sourceLines = (prefix: string, source: string): ReadonlyArray<SourceLine> =>
  source
    .trimEnd()
    .split("\n")
    .map((text, index) => ({ id: `${prefix}-${index}`, text }));

const stream = sourceLines("shape-stream", streamSource);
const page = sourceLines("shape-page", pageSource);
const weighted = sourceLines("shape-weighted", weightedSource);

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

const section = "Beyond a worker pool";

export const day03ShapeFrames: ReadonlyArray<SourceFrame> = [
  {
    section,
    title: "A worker count isn’t always enough",
    filename: "",
    explanation:
      "So far, every product has been ready to import and counted as one piece of work. What changes when rows arrive gradually, requests return different types, or some products take more work than others?",
    implication: "These examples run in the playground rather than the animation.",
    lines: [],
    focus: [],
  },
  {
    snapshot: "day-03/20-stream-rows",
    section,
    technology: "effect",
    title: "Import a file without loading it all into memory",
    filename: "src/exports/import-export.ts",
    explanation:
      "A supplier sends a 5,000-row CSV file. Loading it all before importing wastes memory. `Stream.fromAsyncIterable` reads it one row at a time.",
    implication:
      "When three imports are busy, reading waits until one finishes. That pause is backpressure, and `Stream.mapEffect` gives it to us through `concurrency: 3`. Cancelling the import also stops the reader. Run this uses 12 rows.",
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
    technology: "effect",
    group: "named-loads",
    title: "Different requests, one concurrency limit",
    filename: "src/product-page/load-product-page.ts",
    explanation:
      "A product page needs the product, its stock level and its reviews. Each comes from a different service and has a different type. Run two requests at a time.",
    implication:
      "`Effect.all` returns `{ product, stock, reviews }` with each type preserved. `concurrency: 2` sets the limit. `Promise.all` has no limit option, so we'd need a limiter as well. If the stock request for page 7 fails, `Effect.all` stops the product load, never starts reviews, and reports the stock error. Run this shows it.",
    docs: [api("Effect", "all", "Run a struct or tuple of Effects with a limit")],
    references: [
      {
        text: "concurrency: 2",
        line: lineOf(page, "concurrency: 2"),
        symbol: "concurrency",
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
    snapshot: "day-03/22-weighted-imports",
    section,
    technology: "effect",
    title: "What if one import costs twice as much?",
    filename: "src/products/weighted-imports.ts",
    explanation:
      "The supplier allows 4 units of work at once. A plain product uses 1; a gallery uses 2 because its images take more work. Four gallery imports would use 8 units, so a count of products isn't enough.",
    implication:
      "`Semaphore.make(4)` tracks the limit. `Semaphore.withPermits` takes the units an import needs and returns them after success, failure or cancellation. Small imports can keep taking one free unit while a gallery waits for two. The `forEach` call has no limit of its own; the semaphore sets it.",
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
