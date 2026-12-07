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

const section = "Other shapes";

export const day03ShapeFrames: ReadonlyArray<SourceFrame> = [
  {
    section,
    title: "Other shapes of the same limit",
    filename: "",
    explanation:
      "So far the limit sat on a list of product ids we already had. Real work isn't always shaped like that: rows arrive from a file, a page needs different kinds of data, and some imports cost the supplier more than others.",
    implication:
      "In Effect, each of these is still one option on the call that runs the work, or one value the calls share.",
    lines: [],
    focus: [],
  },
  {
    snapshot: "day-03/20-stream-rows",
    section,
    title: "Import rows as the export arrives",
    filename: "effect/import-export.ts",
    explanation:
      "A supplier sends a 5,000-row CSV export. Reading every row into memory before importing wastes memory, and starting 5,000 imports at once is the problem we started with. `Stream.fromAsyncIterable` reads the file one row at a time, and `Stream.mapEffect` imports each row with `concurrency: 3`.",
    implication:
      "The stream reads the next row only when an import slot frees up, so reading never gets more than three rows ahead of importing. That pause is called backpressure. Our TypeScript worker pool can pull from an async iterator too; with Effect, the backpressure comes from the same one option, and cancelling the import stops the reading as well. The demo reads the first 12 rows so the output fits.",
    points: [
      "Imports at once: at most 3",
      "Rows read but not imported: at most 3",
      "Next row: read when an import finishes",
    ],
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
      "A product page needs three things from three services: the product, its stock level and its reviews. Each has a different type. We don't want to hit the services with every request at once, so we allow two at a time.",
    implication:
      "`Effect.all` takes the three loads as an object with `concurrency: 2` and returns `{ product, stock, reviews }`, each with its own type. `Promise.all` has no limit option. A hand-written limiter can cap it, but keeping each result's type needs extra typing work.",
    points: [
      "Product and stock: start together",
      "Reviews: start when stock finishes",
      "Result: product, stock and reviews by name",
    ],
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
    implication:
      "`Effect.all` interrupts the product load and never starts reviews. It waits for the product load to stop, then reports the stock error.",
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
      "The supplier gives us 4 units of capacity. A plain product uses 1 unit. A product with a big image gallery uses 2, because downloading the gallery is heavier. With `concurrency: 4`, four gallery products would use 8 units.",
    implication:
      "`Semaphore.make(4)` holds the 4 units. `Semaphore.withPermits` takes `cost(product)` units before an import starts and gives them back when it ends, even if it fails or is cancelled. `forEach` can start everything because the semaphore sets the limit. Watch product 4: each time a single unit frees up, a 1-unit product takes it, so a long run of small products can hold a gallery product back. In plain TypeScript, we'd use a semaphore library or maintain the counter, queue and permit cleanup ourselves.",
    points: [
      "Units in use: never above 4",
      "Products 5, 6 and 8 (1 unit): each takes a single unit as soon as one frees up",
      "Product 4 (gallery): waits until 0.90s, when product 2 finishes and frees 2 units",
    ],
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
