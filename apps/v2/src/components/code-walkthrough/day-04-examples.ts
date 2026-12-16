import search from "./snapshots/day-04/03-search/src/search.ts?raw";
import batching from "./snapshots/day-04/04-batching/src/batch.ts?raw";
import pagination from "./snapshots/day-04/05-pagination/src/pages.ts?raw";
import progress from "./snapshots/day-04/06-progress/src/progress.ts?raw";
import ndjson from "./snapshots/day-04/07-export/src/export.ts?raw";
import polling from "./snapshots/day-04/08-polling/src/poll.ts?raw";
import subscription from "./snapshots/day-04/09-subscription/src/subscription.ts?raw";
import type { SourceFrame } from "./compile";

export const exampleHoverSymbols = [
  "debounce",
  "changes",
  "switchMap",
  "fromEffect",
  "searchProducts",
  "typedQueries",
  "groupedWithin",
  "runForEach",
  "analyticsEvents",
  "paginate",
  "take",
  "fetchPage",
  "scan",
  "decodeText",
  "splitLines",
  "mapEffect",
  "decodeRow",
  "saveRow",
  "fromEffectSchedule",
  "spaced",
  "takeUntil",
  "callback",
  "acquireRelease",
  "offerUnsafe",
  "subscribePrices",
];

interface Example {
  readonly slug: string;
  readonly file: string;
  readonly source: string;
  readonly title: string;
  readonly explanation: string;
  readonly implication: string;
  readonly symbols: ReadonlyArray<string>;
}

const examples: ReadonlyArray<Example> = [
  {
    slug: "03-search",
    file: "search.ts",
    source: search,
    title: "Search only for the latest settled query",
    explanation:
      "A shopper types, pauses, then changes their search before the first response arrives. Wait for 300 ms of quiet with `Stream.debounce`. `Stream.changes` skips the repeated settled query. `Stream.switchMap` interrupts the previous request when a different settled query arrives.",
    implication:
      "“e” and “ef” never start requests. “effect” starts once, then gets interrupted. Only “effect streams” reaches the screen. A new keystroke alone does not cancel: the new query must pass the debounce. The request adapter must support interruption too; this one uses an interruptible simulated request.",
    symbols: ["debounce", "changes", "switchMap"],
  },
  {
    slug: "04-batching",
    file: "batch.ts",
    source: batching,
    title: "Send three events or flush after one second",
    explanation:
      'A busy page should send analytics together, but a quiet page should not leave two events waiting forever. `Stream.groupedWithin(3, "1 second")` sends whichever limit is reached first. The timer starts with the first event in each batch, not at subscription.',
    implication:
      "Events 1–3 fill a batch before the timer. Events 4–5 flush on time, before event 6 arrives. Event 6 also flushes on time while the source is still open. `Stream.runForEach` sends one batch at a time. This groups events; it does not make delivery durable.",
    symbols: ["groupedWithin", "runForEach"],
  },
  {
    slug: "05-pagination",
    file: "pages.ts",
    source: pagination,
    title: "Stop fetching pages after five products",
    explanation:
      "A picker needs five products, not the whole catalogue. `Stream.paginate` requests a page and follows its next cursor only when more values are needed. The adapter returns the page’s rows and `Option.none()` when no cursor remains.",
    implication:
      "`Stream.take(5)` reads pages 1 and 2, emits products 1–5, and never requests page 3. Product 6 was already fetched in page 2; stopping cannot undo that request.",
    symbols: ["paginate", "take"],
  },
  {
    slug: "06-progress",
    file: "progress.ts",
    source: progress,
    title: "Add completed rows to the progress count",
    explanation:
      "A user watches an import finish rows one by one. `Stream.scan` emits the initial zero, then adds each completion count. The viewer receives progress without collecting every event.",
    implication:
      "The demo disconnects the viewer after two rows. Its subscription stops; the separately owned job still saves rows 3–5. Disconnecting from progress is not a request to cancel the job. This demo keeps the job in the outer scope, not in a durable worker.",
    symbols: ["scan", "runForEach"],
  },
  {
    slug: "07-export",
    file: "export.ts",
    source: ndjson,
    title: "Decode export rows as bytes arrive",
    explanation:
      "A user imports an NDJSON export without waiting for the whole download. `Stream.decodeText` handles UTF-8 across byte chunks; `Stream.splitLines` joins partial lines. `decodeRow` parses each JSON line with its schema.",
    implication:
      "`Stream.mapEffect` saves at most two rows concurrently and downstream demand slows reading. Rows finish before the response closes. No whole-export array is collected. A single oversized line can still grow the line buffer; untrusted exports also need a line-size limit.",
    symbols: ["decodeText", "splitLines", "mapEffect"],
  },
  {
    slug: "08-polling",
    file: "poll.ts",
    source: polling,
    title: "Poll until the job reaches a terminal state",
    explanation:
      "A user waits for a report whose API has no live updates. `Stream.fromEffectSchedule` requests status immediately, then uses `Schedule.spaced` between requests. `Stream.changes` hides repeated statuses.",
    implication:
      "`Stream.takeUntil` includes “complete” or “failed”, then stops polling. Five requests produce three screen updates: queued, running, complete. Request failures still fail the stream; retries are a separate policy.",
    symbols: ["fromEffectSchedule", "changes", "takeUntil"],
  },
  {
    slug: "09-subscription",
    file: "subscription.ts",
    source: subscription,
    title: "Release a live feed when the viewer stops",
    explanation:
      "A price panel renders more slowly than prices arrive. `Stream.callback` bridges the push source with a two-value sliding buffer: when full, discard the oldest queued price. This is suitable for current prices, not a ledger that must retain every event.",
    implication:
      "`Effect.acquireRelease` owns unsubscribe. After four displayed prices, `Stream.take` closes the scope and releases the feed. Aborting the run also releases it. The buffer bounds queued values, not bytes or work already running in the producer.",
    symbols: ["callback", "acquireRelease", "take"],
  },
];

export const exampleFrames: ReadonlyArray<SourceFrame> = examples.map((example) => {
  const lines = example.source
    .trimEnd()
    .split("\n")
    .map((text, index) => ({
      id: `day04-${example.slug}-${index}`,
      text,
    }));
  return {
    snapshot: `day-04/${example.slug}`,
    section: "Other streams you already have",
    technology: "effect",
    group: `day04-${example.slug}`,
    filename: `src/${example.file}`,
    title: example.title,
    explanation: example.explanation,
    implication: example.implication,
    lines,
    focus: lines
      .filter(({ text }) => example.symbols.some((symbol) => text.includes(`.${symbol}`)))
      .map(({ id }) => id),
    references: example.symbols.flatMap((symbol) => {
      const module = symbol === "acquireRelease" ? "Effect" : "Stream";
      const text = `${module}.${symbol}`;
      const line = lines.find((line) => line.text.includes(text));
      return line && `${example.explanation} ${example.implication}`.includes(text)
        ? [{ text, line: line.id, symbol }]
        : [];
    }),
    docs: example.symbols.map((symbol) => {
      const module = symbol === "acquireRelease" ? "Effect" : "Stream";
      return {
        label: `${module}.${symbol}`,
        href: `https://effect.website/docs/v4/api/effect/${module}/#${symbol}`,
        icon: "/walkthrough/effect.svg",
      };
    }),
  };
});
