import streamSource from "./snapshots/day-03/20-stream-rows/src/exports/import-export.ts?raw";
import pageSource from "./snapshots/day-03/21-named-loads/src/product-page/load-product-page.ts?raw";
import localSource from "./snapshots/day-03/23-shared-limit/src/per-import.ts?raw";
import sharedSource from "./snapshots/day-03/23-shared-limit/src/shared-limit.ts?raw";
import type { SourceFrame, SourceLine } from "./compile";

const sourceLines = (prefix: string, source: string): ReadonlyArray<SourceLine> =>
  source
    .trimEnd()
    .split("\n")
    .map((text, index) => ({ id: `${prefix}-${index}`, text }));

const stream = sourceLines("shape-stream", streamSource);
const page = sourceLines("shape-page", pageSource);
const local = sourceLines("shape-local", localSource);
const shared = sourceLines("shape-shared", sharedSource);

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
  "withPermit",
  "makeImporter",
  "limit",
  "fetchProduct",
];

const section = "Beyond a worker pool";

const permitProse = [
  {
    id: "permit-setup",
    text: "We want at most three requests to the product API across both imports. A semaphore keeps count. One permit lets us make one request.",
  },
  {
    id: "permit-scope",
    text: "We run `makeImporter` once when the server starts. `Semaphore.make(3)` creates three permits. Alice and Bob both call the function we get back, so they share those permits.",
  },
  {
    id: "permit-gate",
    text: "`Semaphore.withPermit` waits for a permit before it runs `fetchProduct`. It gives the permit back when the request finishes, fails or gets cancelled.",
  },
  {
    id: "permit-release",
    text: "Alice uses all three permits, so Bob waits. When Alice cancels her import, her requests stop and Bob’s start.",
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
    section,
    title: "What if two users import products at once?",
    snapshot: "day-03/23-shared-limit",
    technology: "effect",
    filename: "src/per-import.ts",
    explanation:
      "Alice starts an import. Our server sends three requests to the product API. Before any of them finish, Bob starts his own import.",
    implication:
      "Now we have six requests running. `concurrency: 3` applies to each call to `Effect.forEach`. Alice and Bob each get three.",
    lines: local,
    focus: find(local, "concurrency: 3"),
    trace: { scenario: "imports-local", focus: { permits: find(local, "concurrency: 3") } },
    references: [
      { text: "concurrency: 3", line: lineOf(local, "concurrency: 3"), symbol: "concurrency" },
      { text: "Effect.forEach", line: lineOf(local, "Effect.forEach"), symbol: "forEach" },
    ],
  },
  {
    snapshot: "day-03/23-shared-limit",
    section,
    technology: "effect",
    title: "Three requests between them",
    filename: "src/shared-limit.ts",
    explanation: permitProse.map(({ text }) => text).join(" "),
    implication: "",
    prose: permitProse,
    trace: {
      scenario: "imports-shared",
      focus: { permits: find(shared, "Semaphore.withPermit") },
    },
    links: [{ text: "semaphore", href: "https://effect.website/docs/v4/api/effect/Semaphore/" }],
    docs: [
      api("Semaphore", "make", "Create the shared request limit"),
      api("Semaphore", "withPermit", "Borrow a permit for one request"),
    ],
    references: [
      {
        text: "makeImporter",
        line: lineOf(shared, "const makeImporter"),
        symbol: "makeImporter",
        note: "Running this once per user would give each user a separate limit.",
      },
      {
        text: "fetchProduct",
        line: lineOf(shared, "fetchProduct(id)"),
        symbol: "fetchProduct",
        note: "The same semaphore can guard this request inside Effect.validate or Stream.mapEffect.",
      },
      {
        text: "Semaphore.make(3)",
        line: lineOf(shared, "Semaphore.make(3)"),
        symbol: "Semaphore",
        note: "The limit applies to this server process. Another process would have its own semaphore.",
      },
      {
        text: "Semaphore.withPermit",
        line: lineOf(shared, "Semaphore.withPermit"),
        symbol: "withPermit",
      },
    ],
    lines: shared,
    focus: find(shared, "Semaphore.withPermit"),
  },
];
