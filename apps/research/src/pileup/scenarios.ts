export type LineRole = "harness" | "scenario";

export type RawLine = {
  readonly id: string;
  readonly text: string;
  readonly role: LineRole;
};

export type OutcomeKind = "baseline" | "leaked" | "freed" | "capped";

export type ScenarioMetric = {
  readonly label: string;
  readonly figure: string;
  readonly unit: string;
  readonly caption: string;
};

export type ScenarioReference = {
  readonly text: string;
  readonly line: string;
  readonly symbol: string;
  readonly note?: string;
  readonly lines?: ReadonlyArray<string>;
};

export type ScenarioVariant = {
  readonly id: string;
  readonly label: string;
  readonly outcome: OutcomeKind;
  readonly outcomeLabel: string;
  readonly summary: string;
  readonly references: ReadonlyArray<ScenarioReference>;
  readonly metrics: ReadonlyArray<ScenarioMetric>;
  readonly ratio: number;
  readonly lines: ReadonlyArray<RawLine>;
};

export type Scenario = {
  readonly id: string;
  readonly label: string;
  readonly file: string;
  readonly family: "runtime" | "dom";
  readonly variants: readonly [ScenarioVariant, ...Array<ScenarioVariant>];
};

const h = (id: string, text: string): RawLine => ({ id, text, role: "harness" });
const s = (id: string, text: string): RawLine => ({ id, text, role: "scenario" });

const runtimeHarness = (
  setup: ReadonlyArray<RawLine>,
  body: ReadonlyArray<RawLine>,
): ReadonlyArray<RawLine> => [
  ...setup,
  h("rt-refs", "const refs = [];"),
  h("rt-loop-open", "for (let i = 0; i < 100; i++) {"),
  h("rt-view", "  const view = { i, rows: new Array(10_000) };"),
  h("rt-weakref", "  refs.push(new WeakRef(view));"),
  ...body,
  h("rt-loop-close", "}"),
  h("rt-gc", "gc(); // node --expose-gc | Bun.gc(true)"),
  h("rt-alive", "const alive = refs.filter((r) => r.deref() !== undefined).length;"),
];

const domHarness = (body: ReadonlyArray<RawLine>): ReadonlyArray<RawLine> => [
  h("dom-store", "window.closedPanels = [];"),
  h("dom-loop-open", "for (let i = 0; i < 100; i++) {"),
  h("dom-create", '  const panel = document.createElement("section");'),
  h("dom-fill", '  panel.innerHTML = "<p>row</p>".repeat(100);'),
  h("dom-append", '  document.querySelector("main")?.append(panel);'),
  h("dom-remove", "  panel.remove();"),
  ...body,
  h("dom-loop-close", "}"),
  h("dom-gc", 'await cdp.send("HeapProfiler.collectGarbage");'),
  h("dom-metrics", "const { Nodes } = await page.metrics();"),
];

export const PILEUP_HOVER_SYMBOLS: ReadonlyArray<string> = [
  "refs",
  "view",
  "Array",
  "push",
  "filter",
  "WeakRef",
  "deref",
  "gc",
  "alive",
  "app",
  "EventTarget",
  "addEventListener",
  "closed",
  "AbortController",
  "signal",
  "abort",
  "setInterval",
  "clearInterval",
  "id",
  "cache",
  "Map",
  "set",
  "size",
  "keys",
  "next",
  "delete",
  "notes",
  "WeakMap",
  "Promise",
  "shutdown",
  "then",
  "race",
  "resolve",
  "handlers",
  "label",
  "unused",
  "labelOnly",
  "closedPanels",
  "panel",
  "createElement",
  "innerHTML",
  "repeat",
  "querySelector",
  "append",
  "remove",
  "firstChild",
  "Nodes",
];

export const pileupScenarios: readonly [Scenario, ...Array<Scenario>] = [
  {
    id: "plain",
    label: "Plain harness",
    file: "measure.mjs",
    family: "runtime",
    variants: [
      {
        id: "baseline",
        label: "Baseline",
        outcome: "baseline",
        outcomeLabel: "Baseline",
        summary:
          "`WeakRef` observes each `view` without pinning it. With nothing retaining `view` after the loop, `gc` frees all 100 objects and `deref` returns `undefined`.",
        references: [
          { text: "WeakRef", line: "rt-weakref", symbol: "WeakRef", lines: ["rt-weakref"] },
          { text: "view", line: "rt-view", symbol: "view", lines: ["rt-view", "rt-weakref"] },
          { text: "gc", line: "rt-gc", symbol: "gc", lines: ["rt-gc"] },
          { text: "deref", line: "rt-alive", symbol: "deref", lines: ["rt-alive"] },
        ],
        metrics: [
          { label: "Node (V8)", figure: "0", unit: "/ 100", caption: "all freed after GC" },
          { label: "Bun (JSC)", figure: "0", unit: "/ 100", caption: "all freed after GC" },
        ],
        ratio: 0,
        lines: runtimeHarness([], [h("rt-slot", "  // pick a scenario above to inject code here")]),
      },
    ],
  },
  {
    id: "listeners",
    label: "Listeners",
    file: "01-listeners.mjs",
    family: "runtime",
    variants: [
      {
        id: "leaked",
        label: "Left behind",
        outcome: "leaked",
        outcomeLabel: "Leaked",
        summary:
          "The long-lived `EventTarget` (`app`) keeps every listener registered with `addEventListener`, and each callback closes over `view`, pinning all 100 objects.",
        references: [
          { text: "EventTarget", line: "ls-target", symbol: "EventTarget", lines: ["ls-target"] },
          { text: "app", line: "ls-target", symbol: "app", lines: ["ls-target", "ls-add"] },
          {
            text: "addEventListener",
            line: "ls-add",
            symbol: "addEventListener",
            lines: ["ls-add"],
          },
          { text: "view", line: "ls-add", symbol: "view", lines: ["rt-view", "ls-add"] },
        ],
        metrics: [
          { label: "Node (V8)", figure: "100", unit: "/ 100", caption: "still alive after GC" },
          { label: "Bun (JSC)", figure: "100", unit: "/ 100", caption: "still alive after GC" },
        ],
        ratio: 1,
        lines: runtimeHarness(
          [s("ls-target", "const app = new EventTarget();")],
          [s("ls-add", '  app.addEventListener("resize", () => view.rows.length);')],
        ),
      },
      {
        id: "freed",
        label: "AbortSignal cleanup",
        outcome: "freed",
        outcomeLabel: "Freed",
        summary:
          "Passing `signal` from an `AbortController` and calling `abort` detaches the listener from `app`, breaking the reference chain to `view`.",
        references: [
          { text: "signal", line: "ls-add-sig", symbol: "signal", lines: ["ls-add-sig"] },
          {
            text: "AbortController",
            line: "ls-ctrl",
            symbol: "AbortController",
            lines: ["ls-ctrl"],
          },
          { text: "abort", line: "ls-abort", symbol: "abort", lines: ["ls-abort"] },
          { text: "app", line: "ls-target", symbol: "app", lines: ["ls-target", "ls-add-sig"] },
          { text: "view", line: "ls-add-sig", symbol: "view", lines: ["rt-view", "ls-add-sig"] },
        ],
        metrics: [
          { label: "Node (V8)", figure: "0", unit: "/ 100", caption: "all freed after GC" },
          { label: "Bun (JSC)", figure: "0", unit: "/ 100", caption: "all freed after GC" },
        ],
        ratio: 0,
        lines: runtimeHarness(
          [s("ls-target", "const app = new EventTarget();")],
          [
            s("ls-ctrl", "  const closed = new AbortController();"),
            s(
              "ls-add-sig",
              '  app.addEventListener("resize", () => view.rows.length, { signal: closed.signal });',
            ),
            s("ls-abort", "  closed.abort();"),
          ],
        ),
      },
    ],
  },
  {
    id: "timers",
    label: "Timers",
    file: "02-timers.mjs",
    family: "runtime",
    variants: [
      {
        id: "leaked",
        label: "Never cleared",
        outcome: "leaked",
        outcomeLabel: "Leaked",
        summary:
          "The runtime's timer queue roots every active `setInterval` callback, keeping every captured `view` alive indefinitely.",
        references: [
          { text: "setInterval", line: "tm-set", symbol: "setInterval", lines: ["tm-set"] },
          { text: "view", line: "tm-set", symbol: "view", lines: ["rt-view", "tm-set"] },
        ],
        metrics: [
          { label: "Node (V8)", figure: "100", unit: "/ 100", caption: "still alive after GC" },
          { label: "Bun (JSC)", figure: "100", unit: "/ 100", caption: "still alive after GC" },
        ],
        ratio: 1,
        lines: runtimeHarness([], [s("tm-set", "  setInterval(() => view.rows.length, 60_000);")]),
      },
      {
        id: "freed",
        label: "Cleared on close",
        outcome: "freed",
        outcomeLabel: "Freed",
        summary:
          "Passing `id` to `clearInterval` removes the callback from the timer queue so GC reclaims every `view`.",
        references: [
          { text: "id", line: "tm-set-id", symbol: "id", lines: ["tm-set-id", "tm-clear"] },
          { text: "clearInterval", line: "tm-clear", symbol: "clearInterval", lines: ["tm-clear"] },
          { text: "view", line: "tm-set-id", symbol: "view", lines: ["rt-view", "tm-set-id"] },
        ],
        metrics: [
          { label: "Node (V8)", figure: "0", unit: "/ 100", caption: "all freed after GC" },
          { label: "Bun (JSC)", figure: "0", unit: "/ 100", caption: "all freed after GC" },
        ],
        ratio: 0,
        lines: runtimeHarness(
          [],
          [
            s("tm-set-id", "  const id = setInterval(() => view.rows.length, 60_000);"),
            s("tm-clear", "  clearInterval(id);"),
          ],
        ),
      },
    ],
  },
  {
    id: "caches",
    label: "Caches",
    file: "03-caches.mjs",
    family: "runtime",
    variants: [
      {
        id: "leaked",
        label: "Unbounded Map",
        outcome: "leaked",
        outcomeLabel: "Leaked",
        summary:
          "A module-level `Map` (`cache`) without eviction grows forever; every `set` call stores a strong reference to `view`.",
        references: [
          { text: "Map", line: "ca-map", symbol: "Map", lines: ["ca-map"] },
          { text: "cache", line: "ca-map", symbol: "cache", lines: ["ca-map", "ca-set"] },
          { text: "set", line: "ca-set", symbol: "set", lines: ["ca-set"] },
          { text: "view", line: "ca-set", symbol: "view", lines: ["rt-view", "ca-set"] },
        ],
        metrics: [
          { label: "Node (V8)", figure: "100", unit: "/ 100", caption: "still alive after GC" },
          { label: "Bun (JSC)", figure: "100", unit: "/ 100", caption: "still alive after GC" },
        ],
        ratio: 1,
        lines: runtimeHarness(
          [s("ca-map", "const cache = new Map();")],
          [s("ca-set", "  cache.set(`query ${i}`, view);")],
        ),
      },
      {
        id: "capped",
        label: "Capped at 10",
        outcome: "capped",
        outcomeLabel: "Capped at 10",
        summary:
          "Calling `delete` on the oldest key once `cache` exceeds 10 entries bounds retention to the newest 10 `view` objects.",
        references: [
          { text: "delete", line: "ca-cap", symbol: "delete", lines: ["ca-cap"] },
          { text: "cache", line: "ca-map", symbol: "cache", lines: ["ca-map", "ca-set", "ca-cap"] },
          { text: "view", line: "ca-set", symbol: "view", lines: ["rt-view", "ca-set"] },
        ],
        metrics: [
          { label: "Node (V8)", figure: "10", unit: "/ 100", caption: "newest 10 kept" },
          { label: "Bun (JSC)", figure: "10", unit: "/ 100", caption: "newest 10 kept" },
        ],
        ratio: 0.1,
        lines: runtimeHarness(
          [s("ca-map", "const cache = new Map();")],
          [
            s("ca-set", "  cache.set(`query ${i}`, view);"),
            s("ca-cap", "  if (cache.size > 10) cache.delete(cache.keys().next().value);"),
          ],
        ),
      },
      {
        id: "weakmap",
        label: "WeakMap",
        outcome: "freed",
        outcomeLabel: "Freed",
        summary:
          "`WeakMap` (`notes`) holds its object keys weakly, so once nothing else points to `view` the entry is reclaimed automatically.",
        references: [
          { text: "WeakMap", line: "ca-weak", symbol: "WeakMap", lines: ["ca-weak"] },
          { text: "notes", line: "ca-weak", symbol: "notes", lines: ["ca-weak", "ca-weak-set"] },
          { text: "view", line: "ca-weak-set", symbol: "view", lines: ["rt-view", "ca-weak-set"] },
        ],
        metrics: [
          { label: "Node (V8)", figure: "0", unit: "/ 100", caption: "all freed after GC" },
          { label: "Bun (JSC)", figure: "0", unit: "/ 100", caption: "all freed after GC" },
        ],
        ratio: 0,
        lines: runtimeHarness(
          [s("ca-weak", "const notes = new WeakMap();")],
          [s("ca-weak-set", '  notes.set(view, "seen");')],
        ),
      },
    ],
  },
  {
    id: "promises",
    label: "Promises",
    file: "04-promises.mjs",
    family: "runtime",
    variants: [
      {
        id: "unsettled",
        label: "Unsettled, unreferenced",
        outcome: "freed",
        outcomeLabel: "Freed",
        summary:
          "A never-settling `Promise` with no external reference is unreachable and gets collected along with its `then` callback and `view`.",
        references: [
          { text: "Promise", line: "pr-orphan", symbol: "Promise", lines: ["pr-orphan"] },
          { text: "then", line: "pr-orphan", symbol: "then", lines: ["pr-orphan"] },
          { text: "view", line: "pr-orphan", symbol: "view", lines: ["rt-view", "pr-orphan"] },
        ],
        metrics: [
          { label: "Node (V8)", figure: "0", unit: "/ 100", caption: "all freed after GC" },
          { label: "Bun (JSC)", figure: "0", unit: "/ 100", caption: "all freed after GC" },
        ],
        ratio: 0,
        lines: runtimeHarness(
          [],
          [s("pr-orphan", "  void new Promise(() => {}).then(() => view.rows.length);")],
        ),
      },
      {
        id: "then",
        label: ".then on shutdown",
        outcome: "leaked",
        outcomeLabel: "Leaked",
        summary:
          "Attaching `then` to one long-lived `shutdown` promise stores every callback in its reaction list, keeping all 100 `view` objects alive.",
        references: [
          { text: "then", line: "pr-then", symbol: "then", lines: ["pr-then"] },
          {
            text: "shutdown",
            line: "pr-shutdown",
            symbol: "shutdown",
            lines: ["pr-shutdown", "pr-then"],
          },
          { text: "view", line: "pr-then", symbol: "view", lines: ["rt-view", "pr-then"] },
        ],
        metrics: [
          { label: "Node (V8)", figure: "100", unit: "/ 100", caption: "still alive after GC" },
          { label: "Bun (JSC)", figure: "100", unit: "/ 100", caption: "still alive after GC" },
        ],
        ratio: 1,
        lines: runtimeHarness(
          [s("pr-shutdown", "const shutdown = new Promise(() => {});")],
          [s("pr-then", "  void shutdown.then(() => view.rows.length);")],
        ),
      },
      {
        id: "race",
        label: "Promise.race on shutdown",
        outcome: "leaked",
        outcomeLabel: "Leaked",
        summary:
          "`Promise.race` settles as soon as either input settles, attaching a reaction to both; `shutdown` retains a reaction referencing `view` for every race until it settles.",
        references: [
          { text: "Promise.race", line: "pr-race", symbol: "race", lines: ["pr-race"] },
          {
            text: "shutdown",
            line: "pr-shutdown",
            symbol: "shutdown",
            lines: ["pr-shutdown", "pr-race"],
          },
          { text: "view", line: "pr-race", symbol: "view", lines: ["rt-view", "pr-race"] },
        ],
        metrics: [
          { label: "Node (V8)", figure: "100", unit: "/ 100", caption: "still alive after GC" },
          { label: "Bun (JSC)", figure: "100", unit: "/ 100", caption: "still alive after GC" },
        ],
        ratio: 1,
        lines: runtimeHarness(
          [s("pr-shutdown", "const shutdown = new Promise(() => {});")],
          [s("pr-race", "  void Promise.race([Promise.resolve(view), shutdown]);")],
        ),
      },
    ],
  },
  {
    id: "closures",
    label: "Closures",
    file: "05-closures.mjs",
    family: "runtime",
    variants: [
      {
        id: "leaked",
        label: "Shared sibling scope",
        outcome: "leaked",
        outcomeLabel: "Leaked",
        summary:
          "V8 and JavaScriptCore pack sibling closures into one lexical environment, so keeping `() => label` inside `handlers` also retains `view` via `unused`.",
        references: [
          { text: "label", line: "cl-label", symbol: "label", lines: ["cl-label", "cl-push"] },
          {
            text: "handlers",
            line: "cl-handlers",
            symbol: "handlers",
            lines: ["cl-handlers", "cl-push"],
          },
          { text: "view", line: "cl-unused", symbol: "view", lines: ["rt-view", "cl-unused"] },
          { text: "unused", line: "cl-unused", symbol: "unused", lines: ["cl-unused"] },
        ],
        metrics: [
          { label: "Node (V8)", figure: "100", unit: "/ 100", caption: "still alive after GC" },
          { label: "Bun (JSC)", figure: "100", unit: "/ 100", caption: "still alive after GC" },
        ],
        ratio: 1,
        lines: runtimeHarness(
          [s("cl-handlers", "const handlers = [];")],
          [
            s("cl-label", "  const label = `screen ${i}`;"),
            s("cl-unused", "  const unused = () => view.rows.length;"),
            s("cl-push", "  handlers.push(() => label);"),
          ],
        ),
      },
      {
        id: "freed",
        label: "Own factory scope",
        outcome: "freed",
        outcomeLabel: "Freed",
        summary:
          "Creating the callback inside `labelOnly` gives it a separate lexical scope stored in `handlers` with no reference to `view`.",
        references: [
          {
            text: "labelOnly",
            line: "cl-factory",
            symbol: "labelOnly",
            lines: ["cl-factory", "cl-push-clean"],
          },
          {
            text: "handlers",
            line: "cl-handlers",
            symbol: "handlers",
            lines: ["cl-handlers", "cl-push-clean"],
          },
          { text: "view", line: "rt-view", symbol: "view", lines: ["rt-view"] },
        ],
        metrics: [
          { label: "Node (V8)", figure: "0", unit: "/ 100", caption: "all freed after GC" },
          { label: "Bun (JSC)", figure: "0", unit: "/ 100", caption: "all freed after GC" },
        ],
        ratio: 0,
        lines: runtimeHarness(
          [
            s("cl-handlers", "const handlers = [];"),
            s("cl-factory", "const labelOnly = (text) => () => text;"),
          ],
          [s("cl-push-clean", "  handlers.push(labelOnly(`screen ${i}`));")],
        ),
      },
    ],
  },
  {
    id: "dom",
    label: "Detached DOM",
    file: "browser-detached-dom.mjs",
    family: "dom",
    variants: [
      {
        id: "leaked",
        label: "Keep one child row",
        outcome: "leaked",
        outcomeLabel: "20,105 nodes",
        summary:
          "Storing `firstChild` in `closedPanels` after `remove` pins the entire detached `panel` subtree, leaving 20,105 `Nodes` in memory.",
        references: [
          { text: "firstChild", line: "dom-keep", symbol: "firstChild", lines: ["dom-keep"] },
          {
            text: "closedPanels",
            line: "dom-store",
            symbol: "closedPanels",
            lines: ["dom-store", "dom-keep"],
          },
          { text: "remove", line: "dom-remove", symbol: "remove", lines: ["dom-remove"] },
          { text: "panel", line: "dom-create", symbol: "panel", lines: ["dom-create", "dom-keep"] },
          { text: "Nodes", line: "dom-metrics", symbol: "Nodes", lines: ["dom-metrics"] },
        ],
        metrics: [
          {
            label: "Chromium",
            figure: "20,105",
            unit: "DOM nodes",
            caption: "100 detached panels × 201 nodes + 5 document nodes",
          },
        ],
        ratio: 1,
        lines: domHarness([s("dom-keep", "  window.closedPanels.push(panel.firstChild);")]),
      },
      {
        id: "freed",
        label: "Keep nothing",
        outcome: "freed",
        outcomeLabel: "5 nodes",
        summary:
          "After `remove` with nothing referencing `panel` or its children, Chromium frees every detached subtree and `Nodes` drops to 5.",
        references: [
          { text: "remove", line: "dom-remove", symbol: "remove", lines: ["dom-remove"] },
          {
            text: "panel",
            line: "dom-create",
            symbol: "panel",
            lines: ["dom-create", "dom-remove"],
          },
          { text: "Nodes", line: "dom-metrics", symbol: "Nodes", lines: ["dom-metrics"] },
        ],
        metrics: [
          {
            label: "Chromium",
            figure: "5",
            unit: "DOM nodes",
            caption: "only the empty document nodes remain",
          },
        ],
        ratio: 0.01,
        lines: domHarness([
          h("dom-clean-note", "  // no JS reference kept to panel or its children"),
        ]),
      },
    ],
  },
];

export type SurprisingCase = {
  readonly id: string;
  readonly scenario: string;
  readonly variant: string;
  readonly kicker: string;
  readonly title: string;
  readonly detail: string;
  readonly source?: number;
};

export const surprisingCases: ReadonlyArray<SurprisingCase> = [
  {
    id: "orphan-promise",
    scenario: "promises",
    variant: "unsettled",
    kicker: "0 / 100 · Freed",
    title: "An unsettled promise doesn't leak on its own",
    detail:
      "With nothing outside pointing to it, GC collects the promise and its callbacks. It leaks only when the long-lived object is the promise itself.",
  },
  {
    id: "promise-race",
    scenario: "promises",
    variant: "race",
    kicker: "100 / 100 · Leaked",
    title: "Promise.race against a shutdown promise adds up",
    detail:
      "Each race registers a reaction on both promises until settlement, so a shutdown promise accumulates one reaction per race.",
    source: 3,
  },
  {
    id: "shared-closure",
    scenario: "closures",
    variant: "leaked",
    kicker: "100 / 100 · Leaked",
    title: "Sibling closures can share one captured scope",
    detail:
      "In both V8 and JavaScriptCore, keeping () => label still retains view because unused captured view in the same scope (engine behaviour, not spec-mandated).",
    source: 4,
  },
];

export function resolvePileupSelection(scenarioId: string, variantId: string) {
  const scenario = pileupScenarios.find((entry) => entry.id === scenarioId) ?? pileupScenarios[0];
  const variant = scenario.variants.find((entry) => entry.id === variantId) ?? scenario.variants[0];
  return { scenario, variant };
}
