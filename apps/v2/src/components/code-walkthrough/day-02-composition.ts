import type { SourceFrame, SourceLine } from "./compile";

const line = (id: string, text: string): SourceLine => ({ id, text });
const effect = line("composition-effect", 'import { Effect } from "effect"');
const products = line("composition-products", 'import { get } from "../shared/products"');
const boundary = [
  line("composition-space", ""),
  line("composition-run", "export const run = (signal: AbortSignal) =>"),
  line("composition-boundary", "  Effect.runPromise(program, { signal })"),
];

export const compositionSharedFiles: ReadonlyMap<string, string> = new Map([
  [
    "import-steps.ts",
    `import { Effect } from "effect"
export interface Track { readonly id: string }
export declare const readExport: Effect.Effect<ReadonlyArray<Track>, Error>
export declare const validateTracks: (tracks: ReadonlyArray<Track>) => Effect.Effect<ReadonlyArray<Track>, Error>
export declare const saveTracks: (tracks: ReadonlyArray<Track>) => Effect.Effect<void, Error>
`,
  ],
]);

const importSituation = {
  id: "import-situation",
  text: "A user starts importing a big export, then hits Cancel. Without cancellation, the import keeps going and saves tracks they asked you not to.",
};
const importOutcome = {
  id: "import-outcome",
  text: "Each stage is an `Effect`. Abort the `signal` while `validateTracks` runs: it's interrupted, and `saveTracks` never starts.",
};
const concurrentSituation = {
  id: "concurrent-situation",
  text: "A page loads three products, two at a time. The user leaves while the first two requests are in flight.",
};
const concurrentOutcome = {
  id: "concurrent-outcome",
  text: "Both active requests are interrupted, and the queued one is never sent. `concurrency: 2` and cancellation work together without extra code.",
};
const refreshSituation = {
  id: "refresh-situation",
  text: "A dashboard refreshes products every 3 seconds. The user closes it. A forgotten interval would keep polling for nobody.",
};
const refreshOutcome = {
  id: "refresh-outcome",
  text: "Abort the `signal` when the dashboard closes. Whatever is running stops: the request in flight, or the 3s wait before the next one.",
};

export const compositionFrames: ReadonlyArray<SourceFrame> = [
  {
    title: "Example: user cancels a big import",
    snapshot: "day-02/06-cancel-import",
    filename: "effect/import-tracks.ts",
    prose: [importSituation, importOutcome],
    explanation: importSituation.text,
    implication: "",
    points: ["readExport: finished", "validateTracks: interrupted", "saveTracks: never starts"],
    lines: [
      effect,
      line(
        "composition-steps",
        'import { readExport, validateTracks, saveTracks } from "../shared/import-steps"',
      ),
      line("import-space", ""),
      line("import-start", "const program = Effect.gen(function* () {"),
      line("import-read", "  const tracks = yield* readExport"),
      line("import-validate", "  const validated = yield* validateTracks(tracks)"),
      line("import-save", "  yield* saveTracks(validated)"),
      line("import-end", "})"),
      ...boundary,
    ],
    focus: ["import-read", "import-validate", "import-save", "composition-boundary"],
    trace: {
      scenario: "import",
      focus: {
        readExport: ["import-read"],
        validateTracks: ["import-validate"],
        saveTracks: ["import-save"],
      },
    },
  },
  {
    title: "Example: user leaves while a batch loads",
    snapshot: "day-02/07-cancel-batch",
    filename: "effect/load-products.ts",
    prose: [concurrentSituation, concurrentOutcome],
    explanation: concurrentSituation.text,
    implication: "",
    points: [
      "Product 1: request aborted",
      "Product 2: request aborted",
      "Product 3: never requested",
    ],
    lines: [
      effect,
      products,
      line("products-space", ""),
      line("product-ids", 'const productIds = ["1", "2", "3"]'),
      line("concurrent-start", "const program = Effect.forEach("),
      line("concurrent-input", "  productIds,"),
      line("concurrent-get", "  (id) => get(`/api/products/${id}`),"),
      line("concurrent-limit", "  { concurrency: 2 },"),
      line("concurrent-end", ")"),
      ...boundary,
    ],
    focus: ["concurrent-start", "concurrent-get", "concurrent-limit", "composition-boundary"],
    trace: {
      scenario: "batch",
      focus: {
        "product 1": ["concurrent-get", "concurrent-limit"],
        "product 2": ["concurrent-get", "concurrent-limit"],
        "product 3": ["concurrent-get", "concurrent-limit"],
      },
    },
  },
  {
    title: "Example: user closes a live dashboard",
    snapshot: "day-02/08-cancel-refresh",
    filename: "effect/refresh-products.ts",
    prose: [refreshSituation, refreshOutcome],
    explanation: refreshSituation.text,
    implication: "",
    points: [
      "Request in flight: aborted",
      "Waiting for the next refresh: wait cancelled",
      "No more refreshes",
    ],
    lines: [
      line("refresh-import", 'import { Effect, Schedule } from "effect"'),
      products,
      line("refresh-space", ""),
      line("refresh-start", 'const program = get("/api/products").pipe('),
      line("refresh-repeat", '  Effect.repeat(Schedule.spaced("3 seconds")),'),
      line("refresh-end", ")"),
      ...boundary,
    ],
    focus: ["refresh-start", "refresh-repeat", "composition-boundary"],
    trace: {
      scenario: "refresh",
      focus: { products: ["refresh-start"], "products:wait": ["refresh-repeat"] },
    },
  },
];
