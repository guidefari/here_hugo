import search from "./snapshots/day-04/03-search/src/search.ts?raw";
import batching from "./snapshots/day-04/04-batching/src/batch.ts?raw";
import pagination from "./snapshots/day-04/05-pagination/src/pages.ts?raw";
import progress from "./snapshots/day-04/06-progress/src/progress.ts?raw";
import ndjson from "./snapshots/day-04/07-export/src/export.ts?raw";
import polling from "./snapshots/day-04/08-polling/src/poll.ts?raw";
import subscription from "./snapshots/day-04/09-subscription/src/subscription.ts?raw";
import type { SourceFrame } from "./compile";
import type { InlineExecution } from "./execution-state";

export const exampleHoverSymbols = [
  "debounce",
  "changes",
  "switchMap",
  "fromEffect",
  "searchProducts",
  "typedQueries",
  "groupedWithin",
  "runForEach",
  "deltas",
  "drop",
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
  readonly demo: InlineExecution["demo"];
  readonly slug: string;
  readonly file: string;
  readonly source: string;
  readonly title: string;
  readonly explanation: string;
  readonly implication: string;
  readonly symbols: ReadonlyArray<string>;
  readonly links?: SourceFrame["links"];
}

const examples: ReadonlyArray<Example> = [
  {
    demo: "search",
    slug: "03-search",
    file: "search.ts",
    source: search,
    title: "Keep an old search from replacing new results",
    explanation:
      "You search for “effect”, then add “streams” before the results arrive. If the first search finishes last, it could replace the results you wanted.",
    implication:
      "`Stream.debounce` waits for 300 ms of quiet. `Stream.changes` skips repeats. When “effect streams” gets through, `Stream.switchMap` interrupts the “effect” search. That happens after the pause, not on the first keystroke. A real fetch would also need to honour the abort signal.",
    symbols: ["debounce", "changes", "switchMap"],
  },
  {
    demo: "batching",
    slug: "04-batching",
    file: "batch.ts",
    source: batching,
    title: "Save the answer without writing every word",
    explanation:
      "In blah.chat, Bhekani saves the answer so far to Convex. As chunks arrive, his loop checks whether 50 ms have passed since the last write. What if the model pauses with a few words still waiting to be saved?",
    implication:
      "The demo logs each write. `Stream.groupedWithin` sends three pieces together or flushes after a second, even during a pause. `Stream.scan` builds the full answer. `Stream.drop` skips the empty starting value. When the stream ends, the last few words go through immediately.",
    links: [
      {
        text: "saves the answer so far",
        href: "https://github.com/planetaryescape/blah.chat/blob/685ca175544ec4b3ea7968591c2fb52dc84e4dd4/packages/backend/convex/generation.ts#L1017-L1035",
      },
      {
        text: "50 ms",
        href: "https://github.com/planetaryescape/blah.chat/blob/685ca175544ec4b3ea7968591c2fb52dc84e4dd4/packages/backend/convex/generation.ts#L838-L849",
      },
    ],
    symbols: ["groupedWithin", "scan", "drop", "runForEach"],
  },
  {
    demo: "pagination",
    slug: "05-pagination",
    file: "pages.ts",
    source: pagination,
    title: "Stop fetching pages after five products",
    explanation:
      "The picker shows five products. The API returns three per page. `Stream.paginate` uses the cursor from each response to request the next page.",
    implication:
      "`Stream.take(5)` stops after product 5. Page 2 already included product 6, but the client never requests page 3.",
    symbols: ["paginate", "take"],
  },
  {
    demo: "progress",
    slug: "06-progress",
    file: "progress.ts",
    source: progress,
    title: "Add completed rows to the progress count",
    explanation:
      "An import runs on the server. The progress panel needs a running total. `Stream.scan` starts at zero and adds each new count without keeping the history.",
    implication:
      "Close the panel after row 2 and the job still saves rows 3–5. The panel owns the subscription. It doesn’t own the job.",
    symbols: ["scan", "runForEach"],
  },
  {
    demo: "export",
    slug: "07-export",
    file: "export.ts",
    source: ndjson,
    title: "Decode export rows as bytes arrive",
    explanation:
      "A supplier sends one JSON record per line (NDJSON). A download can split a character or a line. `Stream.decodeText` handles the characters and `Stream.splitLines` puts each line back together.",
    implication:
      "`Stream.mapEffect` validates each row, then saves up to two at once. Slow saves slow down reading. An invalid row stops this import. The importer never holds the whole export in memory, though one huge line can still fill it.",
    symbols: ["decodeText", "splitLines", "mapEffect"],
  },
  {
    demo: "polling",
    slug: "08-polling",
    file: "poll.ts",
    source: polling,
    title: "Stop polling when the report is ready",
    explanation:
      "The reports API returns only the current status. `Stream.fromEffectSchedule` checks immediately, then waits half a second between checks. `Stream.changes` skips repeated answers.",
    implication:
      "Five requests produce three updates: queued, running, complete. `Stream.takeUntil` lets the final status through, then stops polling whether the job succeeded or failed.",
    symbols: ["fromEffectSchedule", "changes", "takeUntil"],
  },
  {
    demo: "subscription",
    slug: "09-subscription",
    file: "subscription.ts",
    source: subscription,
    title: "Release a live feed when the viewer stops",
    explanation:
      "Prices arrive faster than the panel can display them. `Stream.callback` keeps two waiting prices. When a third arrives, it drops the oldest. That works for a live quote. It would lose trades in a ledger.",
    implication:
      "`Stream.take` ends the stream after four prices. `Effect.acquireRelease` calls the unsubscribe function when the stream ends, even if you interrupt it early.",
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
    execution: { demo: example.demo, line: lines.at(-1)?.id ?? "" },
    section: "Other streams you already have",
    technology: "effect",
    group: `day04-${example.slug}`,
    filename: `src/${example.file}`,
    title: example.title,
    links: example.links ?? [],
    explanation: `${example.explanation} ${example.implication}`,
    implication: "",
    prose: [
      { id: `${example.slug}-problem`, text: example.explanation },
      { id: `${example.slug}-result`, text: example.implication },
    ],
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
