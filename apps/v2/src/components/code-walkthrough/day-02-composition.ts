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

export const compositionFrames: ReadonlyArray<SourceFrame> = [
  {
    title: "Cancel an import",
    filename: "effect/import-tracks.ts",
    explanation:
      "These app functions return `Effect`s. Cancel the import and later stages don't start.",
    implication: "",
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
  },
  {
    title: "Cancel concurrent work",
    filename: "effect/load-products.ts",
    explanation:
      "Two requests at a time (`concurrency: 2`). Cancellation interrupts active requests; queued items don't start.",
    implication: "",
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
  },
  {
    title: "Stop background refresh",
    filename: "effect/refresh-products.ts",
    explanation:
      "Refresh every 30 seconds. Cancellation stops the active request or the wait for the next refresh.",
    implication: "",
    lines: [
      line("refresh-import", 'import { Effect, Schedule } from "effect"'),
      products,
      line("refresh-space", ""),
      line("refresh-start", 'const program = get("/api/products").pipe('),
      line("refresh-repeat", '  Effect.repeat(Schedule.spaced("30 seconds")),'),
      line("refresh-end", ")"),
      ...boundary,
    ],
    focus: ["refresh-start", "refresh-repeat", "composition-boundary"],
  },
];
