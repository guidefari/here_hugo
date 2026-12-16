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

const permitProse = [
  {
    id: "permit-setup",
    text: "We’re adding eight products to our online shop. We can download four files at a time from our supplier’s website.",
  },
  {
    id: "permit-cost",
    text: "Each product has one file with its name and price. If it has a photo gallery, we download a second file alongside the first. `cost` counts how many files we need.",
  },
  {
    id: "permit-gate",
    text: "`Semaphore.make(4)` gives us four permits, one per download. `Semaphore.withPermits` waits for enough permits to start the import and returns them when it finishes.",
  },
  {
    id: "permit-order",
    text: "Product 2 appears twice because it has photos. When product 1 finishes, only one permit frees up. Product 4 needs two, so it waits. Product 5 needs just one, so it starts.",
  },
  {
    id: "permit-limit",
    text: '`concurrency: "unbounded"` lets all eight imports ask for permits at once. The semaphore still limits us to four downloads.',
  },
];

const pageFocus = {
  product: find(page, "product: getProduct"),
  stock: find(page, "stock: getStock"),
  reviews: find(page, "reviews: getReviews"),
};

const pageExample = {
  snapshot: "day-03/21-named-loads",
  section,
  technology: "effect",
  group: "named-loads",
  filename: "src/product-page/load-product-page.ts",
  docs: [api("Effect", "all", "Run a struct or tuple of Effects with a limit")],
  lines: page,
  focus: [...find(page, "Effect.all(", "concurrency: 2"), ...Object.values(pageFocus).flat()],
} as const;

const csvProse = [
  {
    id: "csv-reader",
    text: "`readExport(file)` yields one CSV row at a time. `Stream.fromAsyncIterable` turns that reader into an Effect stream.",
  },
  {
    id: "csv-pipe",
    text: "With `.pipe`, we can write the steps in the order we use them. Each step gets the previous step’s result.",
  },
  {
    id: "csv-imports",
    text: "`Stream.mapEffect` runs `importRow` for each row, up to three at a time (`concurrency: 3`).",
  },
  {
    id: "csv-backpressure",
    text: "While rows 1, 2 and 3 are importing, the reader waits. When row 1 finishes, the stream asks for row 4. That’s backpressure.",
  },
  {
    id: "csv-drain",
    text: "`Stream.runDrain` takes the stream from `mapEffect` and returns an Effect that runs the imports without collecting their results.",
  },
];

export const day03ShapeFrames: ReadonlyArray<SourceFrame> = [
  {
    section,
    title: "When should we read row 4?",
    filename: "",
    explanation:
      "Eight product IDs fit comfortably in an array. Now imagine a CSV with a million rows.",
    implication:
      "If we load the whole file first, we’re holding a million rows in memory just to start three imports.",
    lines: [],
    focus: [],
  },
  {
    snapshot: "day-03/20-stream-rows",
    section,
    technology: "effect",
    title: "Read the next row when an import finishes",
    filename: "src/exports/import-export.ts",
    explanation: csvProse.map(({ text }) => text).join(" "),
    implication: "",
    prose: csvProse,
    links: [{ text: "Effect stream", href: "https://effect.website/docs/v4/api/effect/Stream/" }],
    docs: [
      api("Stream", "mapEffect", "Concurrency for a stream of work"),
      api("Stream", "fromAsyncIterable", "Read an async iterator as a stream"),
    ],
    references: [
      {
        text: "readExport(file)",
        line: lineOf(stream, "readExport(file)"),
        symbol: "readExport",
        note: "This async generator pauses after each row until the stream asks for another.",
      },
      {
        text: "Stream.fromAsyncIterable",
        line: lineOf(stream, "Stream.fromAsyncIterable"),
        symbol: "fromAsyncIterable",
        note: "The second argument turns a file read failure into a ReadExportError.",
      },
      {
        text: ".pipe",
        line: lineOf(stream, ".pipe("),
        symbol: "pipe",
        note: "Here, rows.pipe(f, g) means g(f(rows)).",
      },
      {
        text: "Stream.mapEffect",
        line: lineOf(stream, "Stream.mapEffect"),
        symbol: "mapEffect",
      },
      {
        text: "importRow",
        line: lineOf(stream, "importRow, {"),
        symbol: "importRow",
        note: "In this demo each import takes two seconds.",
      },
      {
        text: "concurrency: 3",
        line: lineOf(stream, "concurrency: 3"),
        symbol: "concurrency",
        note: "One free slot is enough. We don’t wait for all three imports to finish.",
      },
      {
        text: "Stream.runDrain",
        line: lineOf(stream, "Stream.runDrain"),
        symbol: "runDrain",
        note: "The resulting Effect still reports failures.",
      },
    ],
    lines: stream,
    focus: find(
      stream,
      "Stream.fromAsyncIterable",
      "readExport(file)",
      "Stream.mapEffect",
      "Stream.runDrain",
    ),
  },
  {
    ...pageExample,
    title: "Three requests, but only two can run at once",
    explanation:
      "The page for product 42 needs details, stock and reviews. With `concurrency: 2`, `Effect.all` starts the first two requests. Reviews have to wait.",
    implication:
      "Stock comes back first. That frees up a slot for reviews while the details are still loading.",
    trace: { scenario: "page-success", focus: pageFocus },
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
  },
  {
    ...pageExample,
    title: "What if the stock request fails?",
    explanation:
      "We ask for the same three things for product 7. This time the stock service is down. `getStock` fails while `getProduct` is still running.",
    implication:
      "`Effect.all` needs all three results. It interrupts `getProduct` and returns the stock error. `getReviews` never starts.",
    trace: { scenario: "page-failure", focus: pageFocus },
    references: [
      { text: "getStock", line: lineOf(page, "stock: getStock"), symbol: "getStock" },
      { text: "getProduct", line: lineOf(page, "product: getProduct"), symbol: "getProduct" },
      { text: "getReviews", line: lineOf(page, "reviews: getReviews"), symbol: "getReviews" },
      { text: "Effect.all", line: lineOf(page, "Effect.all("), symbol: "all" },
    ],
  },
  {
    snapshot: "day-03/22-weighted-imports",
    section,
    technology: "effect",
    title: "Why does product 5 start before product 4?",
    filename: "src/products/weighted-imports.ts",
    explanation: permitProse.map(({ text }) => text).join(" "),
    implication: "",
    prose: permitProse,
    trace: {
      scenario: "weighted",
      focus: { permits: find(weighted, "Semaphore.withPermits") },
    },
    docs: [
      api("Semaphore", "withPermits", "Take several permits around an Effect"),
      api("Semaphore", "make", "Create a semaphore with a number of permits"),
    ],
    references: [
      {
        text: "cost",
        line: lineOf(weighted, "const cost"),
        symbol: "cost",
        note: "product.gallery is true for products 2, 4 and 7. Each has a separate file of photos.",
      },
      {
        text: 'concurrency: "unbounded"',
        line: lineOf(weighted, '"unbounded"'),
        symbol: "concurrency",
        note: "Effect.forEach starts all eight Effects. The semaphore limits the work inside them.",
      },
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
        note: "The permits are released even if the import fails or is interrupted.",
      },
    ],
    lines: weighted,
    focus: find(weighted, "Semaphore.withPermits"),
  },
];
