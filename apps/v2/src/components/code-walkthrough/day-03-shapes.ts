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
  "all",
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
    title: "What should we limit?",
    filename: "",
    explanation:
      "We’ve been counting products. That works well when we have a list of IDs and each import takes about the same amount of work.",
    implication:
      "We’ll try rows from a file, requests for a page and imports that take different amounts of work. Choose “Run this” to follow each example in the playground.",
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
      "We can import the first row of a CSV before we’ve read the rest of the file. `Stream.fromAsyncIterable` turns our row reader into a stream.",
    implication:
      "Watch row 4 in the playground. With `concurrency: 3`, `Stream.mapEffect` waits for an import to finish before asking for that row. The imports set the pace for the reader. That’s backpressure.",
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
    title: "Three requests, but only two can run at once",
    filename: "src/product-page/load-product-page.ts",
    explanation:
      "Our product page needs details, stock and reviews. With `concurrency: 2`, we start with details and stock. On page 42, stock comes back first, so we can fetch reviews while we’re still waiting for details.",
    implication:
      "Now watch page 7. This time the stock request fails. `Effect.all` interrupts the request for product details and reports the stock error. We never ask for reviews.",
    docs: [api("Effect", "all", "Run a struct or tuple of Effects with a limit")],
    references: [
      {
        text: "Effect.all",
        line: lineOf(page, "Effect.all("),
        symbol: "all",
        note: "On success we get { product, stock, reviews }. Each field keeps its own type, regardless of which request finishes first.",
      },
      {
        text: "concurrency: 2",
        line: lineOf(page, "concurrency: 2"),
        symbol: "concurrency",
        note: "If either request succeeds, reviews can start. If one fails first, reviews never start.",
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
    title: "Why did product 8 start before product 4?",
    filename: "src/products/weighted-imports.ts",
    explanation:
      "Say a product with photos takes twice as much work to import. We use `Semaphore.make(4)` to give ourselves four permits. A product with photos needs two. The rest need one each.",
    implication:
      "Watch what happens each time one permit comes free. `Semaphore.withPermits` lets products 5, 6 and 8 start in turn. Product 4 has photos, so it has to wait until two permits are free at once.",
    docs: [
      api("Semaphore", "withPermits", "Take several permits around an Effect"),
      api("Semaphore", "make", "Create a semaphore with a number of permits"),
    ],
    references: [
      {
        text: "Semaphore.make(4)",
        line: lineOf(weighted, "Semaphore.make(4)"),
        symbol: "Semaphore",
        note: "We can import four plain products at once, two with photos, or one with photos and two without.",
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
