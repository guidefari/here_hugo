import typescriptSource from "./snapshots/day-03/04-worker-pool/import-products.ts?raw";
import finishSource from "./snapshots/day-03/07-pool-unwired/import-products.ts?raw";
import finishEffectSource from "./snapshots/day-03/15-effect-finish-current/src/products/import-products.ts?raw";
import uncoordinatedSource from "./snapshots/day-03/08-pool-uncoordinated/import-products.ts?raw";
import effectSource from "./snapshots/day-03/10-effect-foreach/src/products/import-products.ts?raw";
import validateSource from "./snapshots/day-03/16-effect-validate/src/products/import-products.ts?raw";
import cleanupSource from "./snapshots/day-03/13-effect-cleanup/src/import-with-session.ts?raw";
import plainCleanupSource from "./snapshots/day-03/14-typescript-cleanup/src/import-with-session.ts?raw";
import effectProductSource from "../concurrency-demo/effect-product.ts?raw";
import contractsSource from "../concurrency-demo/contracts.ts?raw";
import type { SourceFrame, SourceLine } from "./compile";
import type { PoolRun } from "./pool-state";
import { day03ShapeFrames, day03ShapeHoverSymbols } from "./day-03-shapes";

const sourceLines = (prefix: string, source: string): ReadonlyArray<SourceLine> =>
  source
    .replaceAll('"./contracts"', '"../shared/contracts"')
    .replaceAll('"./effect-product"', '"../shared/effect-product"')
    .replaceAll('"./effect"', '"../shared/effect"')
    .trimEnd()
    .split("\n")
    .map((text, index) => ({ id: `${prefix}-${index}`, text }));
const plain = sourceLines("pool-ts", typescriptSource);
const finish = sourceLines("pool-ts-finish", finishSource);
const finishEffect = sourceLines("pool-effect-finish", finishEffectSource);
const uncoordinated = sourceLines("pool-ts-uncoordinated", uncoordinatedSource);
const effect = sourceLines("pool-effect", effectSource);
const validate = sourceLines("pool-effect-validate", validateSource);
const cleanup = sourceLines("cleanup", cleanupSource);
const plainCleanup = sourceLines("cleanup-ts", plainCleanupSource);
const line = (lines: ReadonlyArray<SourceLine>, text: string) =>
  lines.find((entry) => entry.text.includes(text))?.id ?? text;
const find = (lines: ReadonlyArray<SourceLine>, ...texts: ReadonlyArray<string>) =>
  lines.flatMap((entry) => (texts.some((text) => entry.text.includes(text)) ? [entry.id] : []));
const ref = (
  lines: ReadonlyArray<SourceLine>,
  text: string,
  at: string,
  symbol: string,
  note: string,
  highlight?: ReadonlyArray<string>,
) => {
  const reference = { text, line: line(lines, at), symbol, note };
  return highlight === undefined ? reference : { ...reference, lines: highlight };
};

function pool(
  implementation: PoolRun["implementation"],
  lines: ReadonlyArray<SourceLine>,
  options: {
    readonly cancel?: PoolRun["cancelPolicy"];
    readonly fail?: NonNullable<PoolRun["fail"]>["policy"];
  } = {},
): PoolRun {
  const call = options.fail === "continue" ? "Effect.validate" : "Effect.forEach";
  const finish = find(lines, "await Promise.all", "if (rejected)", call);
  const focus = {
    admit: find(lines, "remaining.next()", "concurrency:", "length: Math.min", call),
    fetch: find(lines, "await importOne", "importOne,", "Effect.uninterruptible", call),
    save: find(lines, "await importOne", "importOne,", "Effect.uninterruptible", call),
    completed: finish,
    cancelled: find(lines, "throwIfAborted", "if (rejected)", "Effect.uninterruptible", call),
    failed: find(lines, "failure.abort", "if (rejected)", call),
  };
  const base: PoolRun = { implementation, concurrency: 3, focus };
  if (options.cancel) {
    return { ...base, cancelAt: 4000, cancelPolicy: options.cancel };
  }
  return options.fail ? { ...base, fail: { id: 5, afterMs: 1000, policy: options.fail } } : base;
}

const text = (title: string, explanation: string, implication: string): SourceFrame => ({
  title,
  filename: "",
  explanation,
  implication,
  lines: [],
  focus: [],
});
const code = (
  title: string,
  filename: string,
  lines: ReadonlyArray<SourceLine>,
  explanation: string,
  implication: string,
  focus: ReadonlyArray<string>,
): SourceFrame => ({ title, filename, lines, explanation, implication, focus });

export const day03SharedFiles: ReadonlyMap<string, string> = new Map([
  ["contracts.ts", contractsSource],
  ["effect-product.ts", effectProductSource],
  ["product.ts", effectProductSource],
]);
export const day03HoverSymbols = [
  "forEach",
  "validate",
  "AbortController",
  "signal",
  "remaining",
  "worker",
  "importOne",
  "concurrency",
  "allSettled",
  "acquireUseRelease",
  "uninterruptible",
  "openSession",
  "closeSession",
  "next",
  ...day03ShapeHoverSymbols,
];

const conclusion = [
  {
    id: "limits",
    text: "We had 5,000 products to import. `Effect.forEach` let us run three imports at a time without writing a worker pool.",
  },
  {
    id: "cancellation",
    text: "We chose what Cancel meant: stop running imports or let them finish. `Effect.acquireUseRelease` closed the session even on cancellation.",
  },
  {
    id: "failure",
    text: "When product 5 failed, we could stop the batch or use `Effect.validate` to keep going and collect the errors.",
  },
  {
    id: "streaming",
    text: "`Stream.mapEffect` let us read the CSV at the pace we could import it.",
  },
  {
    id: "dependent-results",
    text: "On the product page, `Effect.all` cancelled the request for details when the stock request failed.",
  },
  {
    id: "sharing",
    text: "A shared semaphore limited Alice and Bob to three requests between them, even though they started separate imports.",
  },
  {
    id: "takeaway",
    text: "The code that fetches and saves a product doesn’t need to know any of these rules.",
  },
];

const frames: ReadonlyArray<SourceFrame> = [
  {
    section: "Three at a time",
    ...text(
      "How many imports should run at once?",
      "Say we have 5,000 products to import. One at a time would take hours. Start all 5,000 at once and we might overload the server.",
      "I learnt about bounded concurrency from BK. The idea is simple: pick a limit and start another import whenever one finishes. Let’s try it with three.",
    ),
    links: [
      { text: "bounded concurrency", href: "https://guidefari.com/bounded-concurrency-first/" },
      {
        text: "BK",
        href: "https://digitalgarden.bhekani.com/bounded-concurrency-first/",
      },
    ],
  },
  {
    section: "Three at a time",
    ...text(
      "When can we start product 4?",
      "Let’s import eight products, three at a time. Each fetch takes between 1.6 and 2.4 seconds. Every save takes one second.",
      "Product 2 finishes first. That’s when we can start fetching product 4, even though we’re still saving products 1 and 3.",
    ),
  },
  {
    section: "Three at a time",
    snapshot: "day-03/04-worker-pool",
    technology: "typescript",
    ...code(
      "Build a worker pool",
      "import-products.ts",
      plain,
      "Start with three workers and one list of product IDs. Each worker takes the next ID, fetches the product and saves it before taking another.",
      "The number of workers sets the concurrency limit. Watch the worker that finishes product 2. It takes product 4 straight away.",
      find(plain, "remaining", "worker()", "await importOne", "length: Math.min"),
    ),
    references: [
      ref(
        plain,
        "three workers",
        "() => worker()",
        "worker",
        "The pool starts up to the configured number of workers, or fewer if there are fewer IDs.",
        find(plain, "const workers = Array.from", "length: Math.min", "() => worker()"),
      ),
      ref(
        plain,
        "list of product IDs",
        "const remaining = ids.values()",
        "remaining",
        "All workers share this iterator over the product IDs.",
      ),
      ref(
        plain,
        "takes the next ID",
        "remaining.next()",
        "next",
        "Taking an ID moves the list forward for everyone. Two workers can’t take the same entry.",
      ),
      ref(
        plain,
        "fetches the product and saves it",
        "await importOne",
        "importOne",
        "Each worker waits for the fetch and save to finish before taking another ID.",
      ),
      ref(
        plain,
        "concurrency limit",
        "length: Math.min",
        "concurrency",
        "Try a limit of one. You’ll see each save finish before the next fetch starts.",
      ),
    ],
    pool: pool("typescript", plain),
  },
  {
    section: "Three at a time",
    snapshot: "day-03/10-effect-foreach",
    technology: "effect",
    ...code(
      "Let Effect manage the workers",
      "src/products/import-products.ts",
      effect,
      "We give `Effect.forEach` the IDs, the import function and a concurrency limit. Each import holds its place until the save finishes.",
      "Try a limit of one, then four. Each fetch takes just as long, but the batch finishes sooner. The timelines show which imports overlap.",
      find(effect, "Effect.forEach", "concurrency:", "discard:"),
    ),
    references: [
      ref(
        effect,
        "concurrency limit",
        "concurrency:",
        "concurrency",
        "This limits the number of products in progress, not the number of requests per second.",
      ),
      ref(
        effect,
        "Each import",
        "Effect.forEach",
        "importProduct",
        "An Effect that fetches a product and then saves it.",
      ),
    ],
    links: [
      { text: "Effect.forEach", href: "https://effect.website/docs/v4/api/effect/Effect/#forEach" },
    ],
    pool: pool("effect", effect),
  },
  {
    section: "User cancels",
    ...text(
      "What does “Cancel” mean to the user?",
      "When the user clicks Cancel, we’ve saved three products and we’re fetching three more.",
      "Do we finish those three or stop them too? That’s a business rule. Let’s write it both ways.",
    ),
  },
  {
    section: "User cancels",
    snapshot: "day-03/07-pool-unwired",
    technology: "typescript",
    ...code(
      "Let running imports finish",
      "import-products.ts",
      finish,
      "If we’ll need these products later, why fetch them twice? Let’s finish the imports we’ve started.",
      "Each worker checks the signal before taking another ID. We leave it out of `importOne`, so the worker can finish the fetch and save. Products 4, 5 and 6 get saved. We never start 7 or 8.",
      find(finish, "throwIfAborted", "await importOne", "allSettled"),
    ),
    references: [
      ref(
        finish,
        "checks the signal",
        "throwIfAborted",
        "signal",
        "Once the user cancels, this check stops the worker before it takes another ID.",
      ),
      ref(
        finish,
        "importOne",
        "await importOne",
        "importOne",
        "The worker checks for cancellation only after this promise settles.",
      ),
    ],
    links: [
      {
        text: "fetch and save",
        href: "/play/?snapshot=day-03/07-pool-unwired&file=simulate.ts&from=6",
      },
    ],
    pool: pool("typescript", finish, { cancel: "finish-current" }),
  },
  {
    section: "User cancels",
    snapshot: "day-03/15-effect-finish-current",
    technology: "effect",
    ...code(
      "Let running imports finish",
      "src/products/import-products.ts",
      finishEffect,
      "The caller can still interrupt `Effect.forEach`. We wrap each `importProduct` in `Effect.uninterruptible` so an import that’s already started can finish saving.",
      "Why not wrap the whole batch? Then we’d import 7 and 8 too.",
      find(finishEffect, "Effect.forEach", "Effect.uninterruptible"),
    ),
    references: [
      ref(
        finishEffect,
        "Effect.uninterruptible",
        "Effect.uninterruptible",
        "uninterruptible",
        "This delays interruption until the fetch and save finish. The import can still fail.",
      ),
    ],
    links: [
      { text: "Effect.forEach", href: "https://effect.website/docs/v4/api/effect/Effect/#forEach" },
    ],
    pool: pool("effect", finishEffect, { cancel: "finish-current" }),
  },
  {
    section: "User cancels",
    snapshot: "day-03/06-pool-cancel",
    technology: "typescript",
    ...code(
      "Cancel running imports",
      "import-products.ts",
      plain,
      "What if we’re importing the wrong products? Now we want to stop the three fetches too.",
      "Before, each worker checked for cancellation between imports. Now we also pass the signal to `importOne`, so we can interrupt a fetch or a save.",
      find(plain, "throwIfAborted", "await importOne"),
    ),
    references: [
      ref(
        plain,
        "between imports",
        "signal.throwIfAborted",
        "signal",
        "The worker still checks the signal before taking the next ID.",
      ),
      ref(
        plain,
        "pass the signal",
        "await importOne",
        "signal",
        "Each import receives the shared signal, so cancellation reaches the running fetch or save.",
      ),
    ],
    pool: pool("typescript", plain, { cancel: "interrupt" }),
  },
  {
    section: "User cancels",
    snapshot: "day-03/11-effect-cancel",
    technology: "effect",
    ...code(
      "Cancel running imports",
      "src/products/import-products.ts",
      effect,
      "This time we leave out `Effect.uninterruptible`. When the caller interrupts the fiber running `Effect.forEach`, all three running imports stop.",
      "Watch the fetches for 4, 5 and 6. They stop at four seconds, so we save three products instead of six.",
      find(effect, "Effect.forEach"),
    ),
    references: [
      ref(
        effect,
        "running imports",
        "Effect.forEach",
        "importProduct",
        "The fetches for 4, 5 and 6 stop here. The earlier saves still count.",
      ),
    ],
    links: [
      {
        text: "interrupts the fiber",
        href: "https://effect.website/docs/v4/api/effect/Fiber/#interrupt",
      },
      {
        text: "Effect.forEach",
        href: "https://effect.website/docs/v4/api/effect/Effect/#forEach",
      },
      {
        text: "fetches",
        href: "/play/?snapshot=day-03/11-effect-cancel&file=simulation/supplier.ts&from=9",
      },
    ],
    pool: pool("effect", effect, { cancel: "interrupt" }),
  },
  {
    section: "Cleanup",
    snapshot: "day-03/14-typescript-cleanup",
    technology: "typescript",
    ...code(
      "Close the session, even when cancelled",
      "src/import-with-session.ts",
      plainCleanup,
      "There’s one thing we still want to finish when we cancel. If the import opens a session, it has to close it.",
      "When `importProduct` rejects, we run `closeSession` in `finally`. We wait for it to finish, which is why the caller gets the cancellation error a second after the import stops.",
      find(plainCleanup, "try", "finally", "await"),
    ),
    references: [
      ref(
        plainCleanup,
        "opens a session",
        "await operations.openSession",
        "openSession",
        "If opening the session fails, we never enter the try block. There’s nothing to close.",
      ),
      ref(
        plainCleanup,
        "wait for it to finish",
        "await operations.closeSession",
        "closeSession",
        "Without await, the caller could get the cancellation error while the session was still closing.",
      ),
    ],
    trace: {
      scenario: "cleanup-typescript",
      focus: {
        importing: find(plainCleanup, "importProduct"),
        "close session": find(plainCleanup, "closeSession"),
      },
    },
  },
  {
    section: "Cleanup",
    snapshot: "day-03/13-effect-cleanup",
    technology: "effect",
    ...code(
      "Close the session, even when cancelled",
      "src/import-with-session.ts",
      cleanup,
      "In TypeScript we put `closeSession` in `finally`. With `Effect.acquireUseRelease`, we tell Effect how to open the session, use it and close it.",
      "Once the session opens, Effect runs the close step whether the import succeeds, fails or gets interrupted. Watch the trace: the import stops at 1.2s, but the caller waits until 2.2s for the session to close.",
      find(
        cleanup,
        "acquireUseRelease",
        "session.openSession",
        "session.importProduct",
        "session.closeSession",
      ),
    ),
    references: [
      ref(
        cleanup,
        "close step",
        "session.closeSession",
        "closeSession",
        "Interrupting the import won’t interrupt the close operation.",
      ),
      ref(
        cleanup,
        "Effect.acquireUseRelease",
        "Effect.acquireUseRelease",
        "acquireUseRelease",
        "The import uses the session, then waits for release before the caller receives its outcome.",
      ),
    ],
    trace: {
      scenario: "cleanup",
      focus: {
        importing: find(cleanup, "session.importProduct"),
        "close session": find(cleanup, "session.closeSession"),
      },
    },
  },
  {
    section: "One product fails",
    ...text(
      "Product 5 failed. What’s left to import?",
      "Back to our eight products. If all I know is that product 5 failed, how do I know which of the other seven to import next time?",
      "Let’s keep three lists of IDs: `saved`, `failed` and `remaining`. An import we interrupted still needs work, just like one we never started. Both go in `remaining`.",
    ),
  },
  {
    section: "One product fails",
    snapshot: "day-03/08-pool-uncoordinated",
    technology: "typescript",
    ...code(
      "Keep importing after a failure",
      "import-products.ts",
      uncoordinated,
      "All three workers share the user's signal, but only the worker importing product 5 sees the error. The other two keep going.",
      "By the time the pool reports the error, we’ve saved all seven other products. Only product 5 needs another try.",
      find(uncoordinated, "await importOne", "allSettled", "throw rejected.reason"),
    ),
    references: [
      ref(
        uncoordinated,
        "share the user's signal",
        "const { signal }",
        "signal",
        "Only the user's cancellation reaches every worker.",
      ),
      ref(
        uncoordinated,
        "sees the error",
        "await importOne",
        "importOne",
        "When importOne rejects, this worker exits. The other workers still have a live signal.",
      ),
      ref(
        uncoordinated,
        "reports the error",
        "throw rejected.reason",
        "rejected",
        "Reached only after every other worker has run out of products.",
      ),
    ],
    pool: pool("typescript", uncoordinated, { fail: "continue" }),
  },
  {
    section: "One product fails",
    snapshot: "day-03/16-effect-validate",
    technology: "effect",
    ...code(
      "Keep importing after a failure",
      "src/products/import-products.ts",
      validate,
      "`Effect.validate` tries every product and reports all the errors at the end. When product 5 fails, its slot opens up for product 7.",
      "The TypeScript pool lost a worker when product 5 failed. Effect keeps all three slots available. Both versions save the other seven products.",
      find(validate, "Effect.validate", "concurrency: 3"),
    ),
    references: [
      ref(
        validate,
        "tries every product",
        "Effect.validate",
        "validate",
        "A failed import counts as a result. It doesn’t stop the other imports.",
      ),
      ref(
        validate,
        "three slots",
        "concurrency: 3",
        "concurrency",
        "As soon as an import finishes or fails, another can start.",
      ),
    ],
    links: [
      {
        text: "Effect.validate",
        href: "https://effect.website/docs/v4/api/effect/Effect/#validate",
      },
    ],
    pool: pool("effect", validate, { fail: "continue" }),
  },
  {
    section: "One product fails",
    snapshot: "day-03/09-pool-failure",
    technology: "typescript",
    ...code(
      "Stop the other workers",
      "import-products.ts",
      plain,
      "When product 5 fails, this pool stops the other workers by aborting their shared signal. It waits for every worker to finish before reporting the error.",
      "We’d already saved products 1, 2 and 3. We interrupted 4 and 6, and never started 7 and 8. Those last four go in `remaining`.",
      find(plain, "failure.abort", "allSettled", "if (rejected)", "throw signal.reason"),
    ),
    references: [
      ref(
        plain,
        "stops the other workers",
        "failure.abort(error)",
        "failure",
        "The failing worker aborts a signal shared by every running import.",
      ),
      ref(
        plain,
        "waits for every worker to finish",
        "await Promise.allSettled",
        "allSettled",
        "The pool does not return until every worker has settled.",
      ),
    ],
    pool: pool("typescript", plain, { fail: "stop" }),
  },
  {
    section: "One product fails",
    snapshot: "day-03/12-effect-failure",
    technology: "effect",
    ...code(
      "Stop the other workers",
      "src/products/import-products.ts",
      effect,
      "Keep the same concurrency limit, but replace `Effect.validate` with `Effect.forEach`. Now the first failure stops the other imports.",
      "When product 5 fails, Effect interrupts 4 and 6 before 7 or 8 can start. All four go in `remaining`.",
      find(effect, "Effect.forEach"),
    ),
    references: [
      ref(
        effect,
        "stops the other imports",
        "Effect.forEach",
        "forEach",
        "An unhandled failure interrupts the other running imports. Products already saved stay saved.",
      ),
      ref(
        effect,
        "concurrency limit",
        "concurrency: 3",
        "concurrency",
        "Changing this number affects how many products run together, not what happens on failure.",
      ),
    ],
    links: [
      { text: "Effect.forEach", href: "https://effect.website/docs/v4/api/effect/Effect/#forEach" },
    ],
    pool: pool("effect", effect, { fail: "stop" }),
  },
  ...day03ShapeFrames,
  {
    section: "What Effect buys us",
    ...text("What did Effect give us?", conclusion.map(({ text }) => text).join(" "), ""),
    prose: conclusion,
    links: [
      { text: "Effect.forEach", target: "Let Effect manage the workers" },
      { text: "worker pool", target: "Build a worker pool" },
      { text: "stop running imports", target: "Cancel running imports", technology: "effect" },
      { text: "let them finish", target: "Let running imports finish", technology: "effect" },
      {
        text: "Effect.acquireUseRelease",
        target: "Close the session, even when cancelled",
        technology: "effect",
      },
      { text: "stop the batch", target: "Stop the other workers", technology: "effect" },
      { text: "Effect.validate", target: "Keep importing after a failure", technology: "effect" },
      { text: "Stream.mapEffect", target: "Read the next row when an import finishes" },
      { text: "Effect.all", target: "What if the stock request fails?" },
      { text: "shared semaphore", target: "Three requests between them" },
      { text: "separate imports", target: "What if two users import products at once?" },
    ],
    docs: [
      {
        label: "Run the Day 3 examples",
        href: "https://github.com/guidefari/effect-pilled/tree/main/packages/day-03-bounded-concurrency",
        icon: "/walkthrough/github.svg",
        description: "TypeScript worker pool, Effect, and a local HTTP demo",
      },
      {
        label: "Bounded concurrency first",
        href: "https://digitalgarden.bhekani.com/bounded-concurrency-first/",
        description: "BK's note that prompted this comparison",
      },
      {
        label: "Semaphore",
        href: "https://effect.website/docs/v4/api/effect/Semaphore/",
        icon: "/walkthrough/effect.svg",
        description: "Share a limit across imports",
      },
      {
        label: "Day 2: cancellation",
        href: "/effect-pilled-day-2-cancellation/",
        description: "Signals and interruption",
      },
    ],
  },
];

const proseSymbols = [
  { text: "Promise.allSettled", symbol: "allSettled" },
  { text: "Effect.forEach", symbol: "forEach" },
];

export const day03Frames: ReadonlyArray<SourceFrame> = frames.map((frame) => {
  const prose = `${frame.explanation}\n${frame.implication}`;
  const references = proseSymbols.flatMap(({ text, symbol }) => {
    if (!prose.includes(`\`${text}\``)) {
      return [];
    }
    if (frame.links?.some((link) => link.text === text)) {
      return [];
    }
    const word = new RegExp(`\\b${symbol}\\b`);
    const target = frame.lines.find((entry) => word.test(entry.text));
    return target ? [{ text, symbol, line: target.id }] : [];
  });
  return { ...frame, references: [...(frame.references ?? []), ...references] };
});
