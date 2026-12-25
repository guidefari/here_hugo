import { Effect } from "effect";

export interface TraceLine {
  readonly id: string;
  readonly text: string;
}

export type TraceStatus = "idle" | "paused" | "running" | "done" | "error";

export interface TraceLocal {
  readonly name: string;
  readonly value: string;
  readonly changed?: boolean;
  readonly muted?: boolean;
}

export interface TraceLogEntry {
  readonly call: string;
  readonly result: string;
  readonly tone?: "neutral" | "paused" | "done" | "error";
}

export interface TraceActionOption {
  readonly id: string;
  readonly label: string;
  readonly hint: string;
  readonly primary?: boolean;
  readonly tone?: "default" | "warn" | "error";
}

export interface TraceSnapshot {
  readonly status: TraceStatus;
  readonly statusLabel: string;
  readonly activeLine: string;
  readonly skippedLines: ReadonlyArray<string>;
  readonly locals: ReadonlyArray<TraceLocal>;
  readonly consoleLogs: ReadonlyArray<string>;
  readonly trace: ReadonlyArray<TraceLogEntry>;
  readonly note: string;
  readonly actions: ReadonlyArray<TraceActionOption>;
}

export interface TraceScenario {
  readonly id: string;
  readonly label: string;
  readonly file: string;
  readonly lines: ReadonlyArray<TraceLine>;
}

const line = (id: string, text: string): TraceLine => ({ id, text });

const twoWayScenario: TraceScenario = {
  id: "two-way",
  label: "Two-way yield",
  file: "check-product.ts",
  lines: [
    line("l1", "function* checkProduct(id: string): Generator<string, string, number> {"),
    line("l2", "  const productStatus = yield `/api/products/${id}`;"),
    line("l3", "  if (productStatus !== 200) return `failed (HTTP ${productStatus})`;"),
    line("l4", "  const stockStatus = yield `/api/products/${id}/stock`;"),
    line("l5", '  return stockStatus === 200 ? "in stock" : "out of stock";'),
    line("l6", "}"),
  ],
};

export const yieldTraceScenarios: ReadonlyArray<TraceScenario> = [
  twoWayScenario,
  {
    id: "interrupt",
    label: ".throw() & .return()",
    file: "fetch-fallback.ts",
    lines: [
      line("l1", "function* fetchWithFallback(url: string): Generator<string, string, number> {"),
      line("l2", "  try {"),
      line("l3", "    const status = yield url;"),
      line("l4", "    return `ok (${status})`;"),
      line("l5", "  } catch (error) {"),
      line("l6", '    yield "/api/products/cache";'),
      line("l7", "    return `fallback (${(error as Error).message})`;"),
      line("l8", "  } finally {"),
      line("l9", '    console.log("released connection");'),
      line("l10", "  }"),
      line("l11", "}"),
    ],
  },
  {
    id: "saga",
    label: "Redux Saga runner",
    file: "load-products.ts",
    lines: [
      line("l1", "function* loadProducts(url: string) {"),
      line("l2", "  try {"),
      line("l3", "    const products = yield call(fetchProducts, url);"),
      line("l4", "    return `loaded ${products.length} products`;"),
      line("l5", "  } catch (error) {"),
      line("l6", "    return `fallback (${(error as Error).message})`;"),
      line("l7", "  }"),
      line("l8", "}"),
    ],
  },
  {
    id: "effect-gen",
    label: "Effect.gen + yield*",
    file: "get-product.ts",
    lines: [
      line("l1", "const getProduct = (id: string) =>"),
      line("l2", "  Effect.gen(function* () {"),
      line("l3", "    const product = yield* fetchProduct(id);"),
      line("l4", "    const stock = yield* fetchStock(product.sku);"),
      line("l5", "    return `${product.name}: ${stock} left`;"),
      line("l6", "  });"),
    ],
  },
  {
    id: "effect-fail",
    label: "Effect.fail short-circuit",
    file: "error-boundary.ts",
    lines: [
      line("l1", "const program = Effect.gen(function* () {"),
      line("l2", "  try {"),
      line("l3", '    const res = yield* get("/api/products");'),
      line("l4", "    return `ok (${res.status})`;"),
      line("l5", "  } catch {"),
      line("l6", '    return "JS catch: never runs";'),
      line("l7", "  } finally {"),
      line("l8", '    console.log("JS finally");'),
      line("l9", "  }"),
      line("l10", "}).pipe("),
      line("l11", "  Effect.catch((error) => Effect.succeed(`Effect.catch: ${error.message}`)),"),
      line("l12", '  Effect.ensuring(Effect.sync(() => console.log("Effect.ensuring"))),'),
      line("l13", ");"),
    ],
  },
];

export function resolveYieldTraceScenario(id: string): TraceScenario {
  return yieldTraceScenarios.find((entry) => entry.id === id) ?? twoWayScenario;
}

function formatIterResult(result: IteratorResult<unknown, unknown>): string {
  const value = result.value === undefined ? "undefined" : JSON.stringify(result.value);
  return `{ value: ${value}, done: ${result.done} }`;
}

function evaluateTwoWay(actionIds: ReadonlyArray<string>): TraceSnapshot {
  let productStatus: number | undefined;
  let stockStatus: number | undefined;

  function* checkProduct(id: string): Generator<string, string, number> {
    productStatus = yield `/api/products/${id}`;
    if (productStatus !== 200) {
      return `failed (HTTP ${productStatus})`;
    }
    stockStatus = yield `/api/products/${id}/stock`;
    return stockStatus === 200 ? "in stock" : "out of stock";
  }

  const job = checkProduct("42");
  const trace: Array<TraceLogEntry> = [
    { call: 'const job = checkProduct("42")', result: "Generator { suspended }", tone: "neutral" },
  ];
  let status: TraceStatus = "idle";
  let statusLabel = "Not started";
  let activeLine = "l1";
  let skippedLines: ReadonlyArray<string> = [];
  let changed: "productStatus" | "stockStatus" | null = null;
  let note = 'Calling checkProduct("42") returns a paused generator. The body has not started yet.';

  for (const action of actionIds) {
    changed = null;
    if (action === "start") {
      const res = job.next();
      trace.push({ call: "job.next()", result: formatIterResult(res), tone: "paused" });
      status = "paused";
      statusLabel = "Paused at line 2";
      activeLine = "l2";
      note =
        'Yielded "/api/products/42" out. Now pick the HTTP status to send back into productStatus.';
    } else if (action === "product-200") {
      const res = job.next(200);
      trace.push({ call: "job.next(200)", result: formatIterResult(res), tone: "paused" });
      status = "paused";
      statusLabel = "Paused at line 4";
      activeLine = "l4";
      changed = "productStatus";
      note =
        '200 landed in productStatus, passed the guard, and paused at line 4 with "/api/products/42/stock".';
    } else if (action === "product-503") {
      const res = job.next(503);
      trace.push({ call: "job.next(503)", result: formatIterResult(res), tone: "error" });
      status = "error";
      statusLabel = "Returned · done: true";
      activeLine = "l3";
      skippedLines = ["l4", "l5"];
      changed = "productStatus";
      note =
        "503 landed in productStatus, hit the early return on line 3, and closed the generator.";
    } else if (action === "stock-200" || action === "stock-404") {
      const code = action === "stock-200" ? 200 : 404;
      const res = job.next(code);
      trace.push({ call: `job.next(${code})`, result: formatIterResult(res), tone: "done" });
      status = "done";
      statusLabel = "Done · returned";
      activeLine = "l5";
      changed = "stockStatus";
      note = `${code} landed in stockStatus, evaluated line 5, and closed with done: true.`;
    } else if (action === "exhausted") {
      const res = job.next();
      trace.push({ call: "job.next()", result: formatIterResult(res), tone: "neutral" });
      status = "done";
      statusLabel = "Exhausted";
      activeLine = "l6";
      note =
        "Already finished — further .next() calls always return { value: undefined, done: true }.";
    }
  }

  let actions: ReadonlyArray<TraceActionOption>;
  if (actionIds.length === 0) {
    actions = [{ id: "start", label: "job.next()", hint: "start body", primary: true }];
  } else if (activeLine === "l2") {
    actions = [
      { id: "product-200", label: "job.next(200)", hint: "productStatus = 200", primary: true },
      { id: "product-503", label: "job.next(503)", hint: "early return", tone: "error" },
    ];
  } else if (activeLine === "l4") {
    actions = [
      { id: "stock-200", label: "job.next(200)", hint: "in stock", primary: true },
      { id: "stock-404", label: "job.next(404)", hint: "out of stock", tone: "warn" },
    ];
  } else if (activeLine !== "l6") {
    actions = [{ id: "exhausted", label: "job.next()", hint: "call after done" }];
  } else {
    actions = [];
  }

  return {
    status,
    statusLabel,
    activeLine,
    skippedLines,
    locals: [
      { name: "id", value: '"42"' },
      {
        name: "productStatus",
        value: productStatus === undefined ? "—" : String(productStatus),
        changed: changed === "productStatus",
        muted: productStatus === undefined,
      },
      {
        name: "stockStatus",
        value: stockStatus === undefined ? "—" : String(stockStatus),
        changed: changed === "stockStatus",
        muted: stockStatus === undefined,
      },
    ],
    consoleLogs: [],
    trace,
    note,
    actions,
  };
}

function evaluateInterrupt(actionIds: ReadonlyArray<string>): TraceSnapshot {
  const consoleLogs: Array<string> = [];
  let caughtMessage: string | undefined;

  function* fetchWithFallback(url: string): Generator<string, string, number> {
    try {
      const status = yield url;
      return `ok (${status})`;
    } catch (error) {
      caughtMessage = error instanceof Error ? error.message : String(error);
      yield "/api/products/cache";
      return `fallback (${caughtMessage})`;
    } finally {
      consoleLogs.push("released connection");
    }
  }

  const job = fetchWithFallback("/api/products/42");
  const trace: Array<TraceLogEntry> = [
    {
      call: 'const job = fetchWithFallback("/api/products/42")',
      result: "Generator { suspended }",
      tone: "neutral",
    },
  ];
  let status: TraceStatus = "idle";
  let statusLabel = "Not started";
  let activeLine = "l1";
  let skippedLines: ReadonlyArray<string> = [];
  let note =
    'Try calling job.return("cancelled") now vs after job.next() to see when finally actually runs.';

  for (const action of actionIds) {
    if (action === "return-early") {
      const res = job.return("cancelled");
      trace.push({ call: 'job.return("cancelled")', result: formatIterResult(res), tone: "done" });
      status = "done";
      statusLabel = "Closed · finally skipped";
      activeLine = "l1";
      skippedLines = ["l2", "l3", "l4", "l5", "l6", "l7", "l8", "l9", "l10"];
      note = "Returned before the first .next() — the body never started, so finally did not run.";
    } else if (action === "start") {
      const res = job.next();
      trace.push({ call: "job.next()", result: formatIterResult(res), tone: "paused" });
      status = "paused";
      statusLabel = "Paused in try (line 3)";
      activeLine = "l3";
      note = "Paused inside try. Now resume normally, throw an error into line 3, or return early.";
    } else if (action === "ok-200") {
      const res = job.next(200);
      trace.push({ call: "job.next(200)", result: formatIterResult(res), tone: "done" });
      status = "done";
      statusLabel = "Done · finally ran";
      activeLine = "l9";
      skippedLines = ["l5", "l6", "l7"];
      note = 'Returned "ok (200)" and ran finally ("released connection").';
    } else if (action === "return-in-try") {
      const res = job.return("cancelled");
      trace.push({ call: 'job.return("cancelled")', result: formatIterResult(res), tone: "done" });
      status = "done";
      statusLabel = "Cancelled · finally ran";
      activeLine = "l9";
      skippedLines = ["l4", "l5", "l6", "l7"];
      note =
        'Exited early from line 3. Because it was inside try, finally ran ("released connection").';
    } else if (action === "throw-timeout") {
      const res = job.throw(new Error("timeout"));
      trace.push({
        call: 'job.throw(new Error("timeout"))',
        result: formatIterResult(res),
        tone: "error",
      });
      status = "paused";
      statusLabel = "Paused in catch (line 6)";
      activeLine = "l6";
      skippedLines = ["l4"];
      note =
        'catch caught Error("timeout"), skipped line 4, and paused at yield "/api/products/cache".';
    } else if (action === "cache-200") {
      const res = job.next(200);
      trace.push({ call: "job.next(200)", result: formatIterResult(res), tone: "done" });
      status = "done";
      statusLabel = "Recovered · finally ran";
      activeLine = "l9";
      skippedLines = ["l4"];
      note = 'Finished catch with "fallback (timeout)" and ran finally ("released connection").';
    } else if (action === "return-in-catch") {
      const res = job.return("cancelled");
      trace.push({ call: 'job.return("cancelled")', result: formatIterResult(res), tone: "done" });
      status = "done";
      statusLabel = "Cancelled · finally ran";
      activeLine = "l9";
      skippedLines = ["l4", "l7"];
      note = 'Cancelled while paused in catch. finally still ran ("released connection").';
    }
  }

  let actions: ReadonlyArray<TraceActionOption>;
  if (actionIds.length === 0) {
    actions = [
      { id: "start", label: "job.next()", hint: "enter try", primary: true },
      { id: "return-early", label: 'job.return("cancelled")', hint: "skips finally", tone: "warn" },
    ];
  } else if (activeLine === "l3") {
    actions = [
      {
        id: "throw-timeout",
        label: 'job.throw(Error("timeout"))',
        hint: "jump to catch",
        primary: true,
        tone: "error",
      },
      { id: "ok-200", label: "job.next(200)", hint: "succeed" },
      { id: "return-in-try", label: 'job.return("cancelled")', hint: "runs finally", tone: "warn" },
    ];
  } else if (activeLine === "l6") {
    actions = [
      {
        id: "return-in-catch",
        label: 'job.return("cancelled")',
        hint: "runs finally",
        primary: true,
        tone: "warn",
      },
      { id: "cache-200", label: "job.next(200)", hint: "finish catch" },
    ];
  } else {
    actions = [];
  }

  return {
    status,
    statusLabel,
    activeLine,
    skippedLines,
    locals: [
      { name: "url", value: '"/api/products/42"' },
      {
        name: "error",
        value: caughtMessage === undefined ? "—" : `Error("${caughtMessage}")`,
        changed: activeLine === "l6",
        muted: caughtMessage === undefined,
      },
    ],
    consoleLogs,
    trace,
    note,
    actions,
  };
}

const call = (fn: string, url: string) => ({ type: "CALL" as const, fn, args: [url] });

function evaluateSaga(actionIds: ReadonlyArray<string>): TraceSnapshot {
  let errorMessage: string | undefined;
  let count: number | undefined;

  function* loadProducts(
    url: string,
  ): Generator<ReturnType<typeof call>, string, ReadonlyArray<string>> {
    try {
      const products = yield call("fetchProducts", url);
      count = products.length;
      return `loaded ${products.length} products`;
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : String(error);
      return `fallback (${errorMessage})`;
    }
  }

  const gen = loadProducts("/api/products");
  const trace: Array<TraceLogEntry> = [
    {
      call: 'runSaga(() => loadProducts("/api/products"))',
      result: "runner created generator",
      tone: "neutral",
    },
  ];
  let status: TraceStatus = "idle";
  let statusLabel = "Ready";
  let activeLine = "l1";
  let skippedLines: ReadonlyArray<string> = [];
  let note = "runSaga calls gen.next() to pull the first instruction object from loadProducts.";

  for (const action of actionIds) {
    if (action === "start") {
      const step = gen.next();
      trace.push({ call: "gen.next()", result: formatIterResult(step), tone: "paused" });
      status = "paused";
      statusLabel = "Paused · CALL yielded";
      activeLine = "l3";
      note =
        'call() returned a plain object without fetching. Now pick how fetchProducts("/api/products") settles:';
    } else if (action === "resolve-200") {
      trace.push({
        call: 'await fetchProducts("/api/products")',
        result: 'resolved ["kettle", "toaster"]',
        tone: "neutral",
      });
      const step = gen.next(["kettle", "toaster"]);
      trace.push({
        call: 'gen.next(["kettle", "toaster"])',
        result: formatIterResult(step),
        tone: "done",
      });
      status = "done";
      statusLabel = "Resolved · done: true";
      activeLine = "l4";
      skippedLines = ["l5", "l6"];
      note = 'Runner resumed with gen.next(products). Line 4 returned "loaded 2 products".';
    } else if (action === "reject-503") {
      trace.push({
        call: 'await fetchProducts("/api/products")',
        result: 'rejected Error("HTTP 503")',
        tone: "error",
      });
      const step = gen.throw(new Error("HTTP 503"));
      trace.push({
        call: 'gen.throw(new Error("HTTP 503"))',
        result: formatIterResult(step),
        tone: "done",
      });
      status = "done";
      statusLabel = "Caught in generator";
      activeLine = "l6";
      skippedLines = ["l4"];
      note =
        "Runner resumed via gen.throw(error), so the generator's catch block caught HTTP 503 and returned the fallback.";
    }
  }

  let actions: ReadonlyArray<TraceActionOption>;
  if (actionIds.length === 0) {
    actions = [{ id: "start", label: "gen.next()", hint: "pull CALL instruction", primary: true }];
  } else if (activeLine === "l3") {
    actions = [
      {
        id: "reject-503",
        label: "Server answers 503",
        hint: "runner calls gen.throw()",
        primary: true,
        tone: "error",
      },
      {
        id: "resolve-200",
        label: "Server answers 200",
        hint: "runner calls gen.next()",
      },
    ];
  } else {
    actions = [];
  }

  return {
    status,
    statusLabel,
    activeLine,
    skippedLines,
    locals: [
      { name: "url", value: '"/api/products"' },
      {
        name: "products",
        value: count === undefined ? "—" : '["kettle", "toaster"]',
        changed: count !== undefined,
        muted: count === undefined,
      },
      {
        name: "error",
        value: errorMessage === undefined ? "—" : `Error("${errorMessage}")`,
        changed: errorMessage !== undefined,
        muted: errorMessage === undefined,
      },
    ],
    consoleLogs: [],
    trace,
    note,
    actions,
  };
}

const fetchProduct = (id: string) => Effect.succeed({ id, sku: "KTL-1", name: "Kettle" });
const fetchStock = (_sku: string) => Effect.succeed(7);

function evaluateEffectGen(actionIds: ReadonlyArray<string>): TraceSnapshot {
  const trace: Array<TraceLogEntry> = [
    {
      call: 'const program = getProduct("42")',
      result: "Effect<string, never, never>",
      tone: "neutral",
    },
  ];
  let status: TraceStatus = "idle";
  let statusLabel = "Lazy Effect";
  let activeLine = "l2";
  let productVal: string | undefined;
  let stockVal: number | undefined;
  let note =
    "Effect.gen has not invoked the generator function yet. Call Effect.runSync(program) to run it.";

  for (const action of actionIds) {
    if (action === "start") {
      const eff = fetchProduct("42");
      const first = eff[Symbol.iterator]().next();
      trace.push({
        call: "Effect.runSync(program) → yield* fetchProduct",
        result: `SingleShotGen: { value: Effect, done: ${first.done} }`,
        tone: "paused",
      });
      status = "paused";
      statusLabel = "SingleShotGen #1";
      activeLine = "l3";
      note =
        'yield* delegates to fetchProduct("42")[Symbol.iterator](). First .next() hands the Effect to the runtime.';
    } else if (action === "resume-product") {
      const product = Effect.runSync(fetchProduct("42"));
      productVal = `{ sku: "${product.sku}", name: "${product.name}" }`;
      trace.push({
        call: `runtime → next(${productVal})`,
        result: "SingleShotGen: { done: true } → product typed!",
        tone: "paused",
      });
      status = "paused";
      statusLabel = "SingleShotGen #2";
      activeLine = "l4";
      note =
        'Runtime evaluates fetchProduct and feeds the object back into SingleShotGen, typing product and yielding fetchStock("KTL-1").';
    } else if (action === "resume-stock") {
      stockVal = Effect.runSync(fetchStock("KTL-1"));
      const finalValue = Effect.runSync(
        Effect.gen(function* () {
          const product = yield* fetchProduct("42");
          const stock = yield* fetchStock(product.sku);
          return `${product.name}: ${stock} left`;
        }),
      );
      trace.push({
        call: `runtime → next(${stockVal})`,
        result: `Exit.Success(${JSON.stringify(finalValue)})`,
        tone: "done",
      });
      status = "done";
      statusLabel = "Exit.Success";
      activeLine = "l5";
      note = 'fetchStock succeeds with 7 (typed as number). Line 5 returns "Kettle: 7 left".';
    }
  }

  let actions: ReadonlyArray<TraceActionOption>;
  if (actionIds.length === 0) {
    actions = [
      { id: "start", label: "Effect.runSync(program)", hint: "yield* fetchProduct", primary: true },
    ];
  } else if (activeLine === "l3") {
    actions = [
      {
        id: "resume-product",
        label: "Runtime runs fetchProduct",
        hint: "resume → product",
        primary: true,
      },
    ];
  } else if (activeLine === "l4") {
    actions = [
      {
        id: "resume-stock",
        label: "Runtime runs fetchStock",
        hint: "resume → stock",
        primary: true,
      },
    ];
  } else {
    actions = [];
  }

  return {
    status,
    statusLabel,
    activeLine,
    skippedLines: [],
    locals: [
      {
        name: "product",
        value: productVal ?? "—",
        changed: activeLine === "l4",
        muted: productVal === undefined,
      },
      {
        name: "stock",
        value: stockVal === undefined ? "—" : String(stockVal),
        changed: activeLine === "l5",
        muted: stockVal === undefined,
      },
    ],
    consoleLogs: [],
    trace,
    note,
    actions,
  };
}

function evaluateEffectFail(actionIds: ReadonlyArray<string>): TraceSnapshot {
  class HttpError extends Error {
    readonly status: number;
    constructor(status: number) {
      super(`HTTP ${status}`);
      this.status = status;
    }
  }

  const consoleLogs: Array<string> = [];
  const trace: Array<TraceLogEntry> = [
    { call: "Effect.runSync(program)", result: "enter Effect.gen body", tone: "neutral" },
  ];
  let status: TraceStatus = "idle";
  let statusLabel = "Ready";
  let activeLine = "l3";
  let skippedLines: ReadonlyArray<string> = [];
  let outcome: string | undefined;
  let note =
    'Compare what happens when get("/api/products") succeeds with 200 vs fails with Effect.fail(new HttpError(503)).';

  const runRealEffect = (mode: "ok" | "fail") => {
    const get = () =>
      mode === "ok" ? Effect.succeed({ status: 200 }) : Effect.fail(new HttpError(503));
    return Effect.runSync(
      Effect.gen(function* () {
        try {
          const res = yield* get();
          return `ok (${res.status})`;
        } catch {
          return "JS catch: never runs";
        } finally {
          consoleLogs.push("JS finally");
        }
      }).pipe(
        Effect.catch((error) => Effect.succeed(`Effect.catch: ${error.message}`)),
        Effect.ensuring(Effect.sync(() => consoleLogs.push("Effect.ensuring"))),
      ),
    );
  };

  for (const action of actionIds) {
    if (action === "fail-503") {
      trace.push({
        call: 'yield* get("/api/products")',
        result: "Exit.Failure(HttpError(503))",
        tone: "error",
      });
      status = "error";
      statusLabel = "Failure yielded";
      activeLine = "l3";
      note =
        "fromIteratorUnsafe receives Failure(HttpError(503)). Step next to see why catch AND finally are skipped:";
    } else if (action === "short-circuit") {
      outcome = runRealEffect("fail");
      trace.push(
        {
          call: "fromIteratorUnsafe short-circuits",
          result: "never calls .throw() or .return()",
          tone: "error",
        },
        {
          call: "Effect.catch + Effect.ensuring",
          result: JSON.stringify(outcome),
          tone: "done",
        },
      );
      status = "done";
      statusLabel = "JS catch & finally skipped";
      activeLine = "l11";
      skippedLines = ["l4", "l5", "l6", "l7", "l8", "l9"];
      note =
        "Effect abandoned the iterator without calling .throw() or .return(). Only Effect.catch and Effect.ensuring ran.";
    } else if (action === "ok-200") {
      outcome = runRealEffect("ok");
      trace.push(
        {
          call: 'yield* get("/api/products")',
          result: "{ status: 200 } → res",
          tone: "paused",
        },
        {
          call: "return + JS finally + Effect.ensuring",
          result: JSON.stringify(outcome),
          tone: "done",
        },
      );
      status = "done";
      statusLabel = "Both cleanups ran";
      activeLine = "l4";
      skippedLines = ["l5", "l6", "l11"];
      note =
        "On success, normal return exits try so JS finally runs — and Effect.ensuring runs too.";
    }
  }

  let actions: ReadonlyArray<TraceActionOption>;
  if (actionIds.length === 0) {
    actions = [
      {
        id: "fail-503",
        label: "Fail with HttpError(503)",
        hint: "see short-circuit",
        primary: true,
        tone: "error",
      },
      { id: "ok-200", label: "Succeed with 200 OK", hint: "normal return" },
    ];
  } else if (actionIds.at(-1) === "fail-503") {
    actions = [
      {
        id: "short-circuit",
        label: "Run Effect.catch + ensuring",
        hint: "skips lines 5–9",
        primary: true,
        tone: "error",
      },
    ];
  } else {
    actions = [];
  }

  return {
    status,
    statusLabel,
    activeLine,
    skippedLines,
    locals: [
      {
        name: "result",
        value: outcome === undefined ? "—" : JSON.stringify(outcome),
        changed: outcome !== undefined,
        muted: outcome === undefined,
      },
    ],
    consoleLogs,
    trace,
    note,
    actions,
  };
}

export function evaluateYieldTrace(
  scenarioId: string,
  actionIds: ReadonlyArray<string>,
): TraceSnapshot {
  switch (scenarioId) {
    case "two-way":
      return evaluateTwoWay(actionIds);
    case "interrupt":
      return evaluateInterrupt(actionIds);
    case "saga":
      return evaluateSaga(actionIds);
    case "effect-gen":
      return evaluateEffectGen(actionIds);
    case "effect-fail":
      return evaluateEffectFail(actionIds);
    default:
      return evaluateTwoWay(actionIds);
  }
}
