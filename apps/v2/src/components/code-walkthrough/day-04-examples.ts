import search from "./snapshots/day-04/03-search/src/search.ts?raw";
import batching from "./snapshots/day-04/04-batching/src/batch.ts?raw";
import pagination from "./snapshots/day-04/05-pagination/src/pages.ts?raw";
import ndjson from "./snapshots/day-04/07-export/src/export.ts?raw";
import subscription from "./snapshots/day-04/09-subscription/src/subscription.ts?raw";
import type { SourceFrame } from "./compile";
import type { InlineExecution } from "./execution-state";

export const exampleHoverSymbols = [
  "delay",
  "Products",
  "service",
  "search",
  "changes",
  "switchMap",
  "fromEffect",
  "searchProducts",
  "typedQueries",
  "groupedWithin",
  "runForEach",
  "deltas",
  "savePartial",
  "ReplyStore",
  "drop",
  "paginate",
  "take",
  "fetchPage",
  "scan",
  "decodeUtf8",
  "save",
  "splitLines",
  "mapEffect",
  "decodeRow",
  "saveRow",
  "callback",
  "acquireRelease",
  "offerUnsafe",
  "Prices",
  "subscribe",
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
  readonly figure?: SourceFrame["figure"];
}

const examples: ReadonlyArray<Example> = [
  {
    demo: "batching",
    slug: "04-batching",
    file: "batch.ts",
    source: batching,
    title: "Save the answer without writing every word",
    explanation:
      "When you reconnect, you can only see what the server has saved. In blah.chat, Bhekani saves the answer so far to Convex. Each time text arrives, the loop checks whether 50 ms have passed since the last write. If the model pauses, the newest words can sit in memory until more text arrives.",
    implication:
      "Here `Stream.groupedWithin` sends a batch after three pieces or one second, even if the model pauses. `Stream.scan` builds the answer so far and `Stream.drop` skips the empty starting value. `Stream.runForEach` saves each version in memory. A clean finish flushes the last batch. If the provider fails, the browser can recover only the last saved version.",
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
    demo: "search",
    slug: "03-search",
    file: "search.ts",
    source: search,
    title: "Keep an old search from replacing new results",
    explanation:
      "You search for “effect”, then add “streams” before the results arrive. If the first search finishes last, it could replace the results you wanted.",
    implication:
      "`Stream.changes` skips repeats. As soon as the query changes, `Stream.switchMap` interrupts the previous search or its timer. `Effect.delay` gives the new query 300 ms to settle before the request starts. Putting the delay first would let an old result slip through during that wait.",
    symbols: ["changes", "switchMap", "delay"],
  },
  {
    demo: "pagination",
    slug: "05-pagination",
    file: "pages.ts",
    source: pagination,
    title: "Stop fetching pages after five products",
    explanation:
      "The picker shows five products. The API returns three per page. `Stream.service` gets the product catalog. `Stream.paginate` passes the next cursor to the catalog until it runs out of pages or the picker has enough products.",
    implication:
      "`Stream.take(5)` stops after product 5. Page 2 already included product 6, but the client never requests page 3.",
    symbols: ["service", "paginate", "take"],
  },
  {
    demo: "export",
    slug: "07-export",
    file: "export.ts",
    source: ndjson,
    title: "Decode export rows as bytes arrive",
    explanation:
      "A supplier sends one JSON record per line (NDJSON). A download can split the “é” in “Café” across reads. The UTF-8 decoder waits for the remaining bytes and rejects malformed text. `Stream.splitLines` puts each line back together.",
    implication:
      "The first `Stream.mapEffect` validates each nonempty line. The second saves up to two products at once. An invalid row stops the import. Earlier writes stay in the catalog. The demo keeps that catalog in memory.",
    symbols: ["splitLines", "mapEffect"],
  },
  {
    demo: "subscription",
    slug: "09-subscription",
    file: "subscription.ts",
    source: subscription,
    title: "What if prices arrive faster than the screen can update?",
    figure: {
      src: "/walkthrough/day04-prices.svg",
      alt: "While the panel draws 101, prices 102 and 103 wait. When 104 arrives, the waiting prices become 103 and 104.",
      width: 400,
      height: 106,
    },
    explanation:
      "The feed sends a price every 100 ms. The panel takes 500 ms to draw one. `Stream.callback` keeps the two newest prices waiting for the panel. When a third arrives, it drops the oldest. That works for a live quote. It would lose trades in a ledger.",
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
  const frame: SourceFrame = {
    snapshot: `day-04/${example.slug}`,
    execution: { demo: example.demo, line: lines.at(-1)?.id ?? "" },
    section: example.demo === "batching" ? "Recover a reply" : "Bonus: Other uses for Stream",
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
      const module = symbol === "acquireRelease" || symbol === "delay" ? "Effect" : "Stream";
      const text = `${module}.${symbol}`;
      const line = lines.find((line) => line.text.includes(text));
      return line && `${example.explanation} ${example.implication}`.includes(text)
        ? [{ text, line: line.id, symbol }]
        : [];
    }),
    docs: example.symbols.map((symbol) => {
      const module = symbol === "acquireRelease" || symbol === "delay" ? "Effect" : "Stream";
      return {
        label: `${module}.${symbol}`,
        href: `https://effect.website/docs/v4/api/effect/${module}/#${symbol}`,
        icon: "/walkthrough/effect.svg",
      };
    }),
  };
  return example.figure ? { ...frame, figure: example.figure } : frame;
});
