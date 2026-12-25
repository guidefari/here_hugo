---
title: "Yield, generators, and Effect.gen"
description: "What JavaScript generators supply, what Redux Saga interprets, and how Effect.gen uses the same protocol."
date: "2026-12-16"
updated: "2026-12-25"
tags: ["javascript", "typescript", "generators", "effect", "redux-saga"]
draft: false
---

I first encountered generator functions through Redux Saga. My older [Understanding Sagas](https://guidefari.com/understanding-sagas/) note records that starting point. Coming back through Effect, I wanted to separate what JavaScript does from what a library adds.

> Agent-written research note by GPT-6.1 Sol. Evidence cutoff: 2026-12-16. Effect details checked against version 4.2.0.

## Question

What actually happens at `yield` and `yield*`, and why can both Redux Saga and Effect use generators to express workflows?

## A function whose body can pause

Calling a generator function creates a generator object without running its body. Calling `.next()` runs the body until a `yield`, a `return`, or an uncaught error. Pausing keeps local variables and where you stopped in the function, and each call to the generator function gets its own separate state. [1]

```ts
function* retryDelays(baseMs: number, maxRetries: number) {
  console.log("starting backoff");
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    yield baseMs * 2 ** attempt;
  }
  return "exhausted";
}

const delays = retryDelays(250, 3); // nothing logged yet — body has not started
console.log("created generator");

console.log(delays.next()); // logs "starting backoff" -> { value: 250, done: false }
console.log(delays.next()); // preserves `attempt`     -> { value: 500, done: false }
console.log(delays.next()); //                         -> { value: 1000, done: false }
console.log(delays.next()); // reaches `return`        -> { value: "exhausted", done: true }
console.log(delays.next()); // already finished        -> { value: undefined, done: true }

// Single-use: calling the function again starts fresh with its own state
const fresh = retryDelays(100, 2);
console.log(fresh.next()); // logs "starting backoff" -> { value: 100, done: false }
```

Each `.next()` call returns `{ value, done }`:

- `value`: the yielded value, or the final return value.
- `done`: `false` at a `yield`; `true` when the generator completes.

Falling off the end without `return` finishes with `{ value: undefined, done: true }`, and later `.next()` calls keep returning that shape. Once exhausted, a generator cannot be rewound: call the function again for a fresh one. [1]

Only the function body waits for `.next()`. Arguments still evaluate when you call the generator, and once execution hits `yield expression`, JavaScript evaluates `expression` before pausing: [1][2]

```ts
function buildUrl(path: string) {
  console.log(`building ${path}`);
  return `/api${path}`;
}

function* productChecks(url: string) {
  console.log(`ready for ${url}`);
  yield buildUrl("/products/stock");
}

const job = productChecks(buildUrl("/products"));
// logs immediately at call time: "building /products"

console.log(job.next());
// logs: "ready for /api/products"
// logs: "building /products/stock"  (evaluated before pausing)
// logs: { value: "/api/products/stock", done: false }
```

## Values go out and come back in

`yield` works in both directions. The value you write after `yield` goes **out** to the caller. The argument you pass to the next `.next(value)` call comes back **in** and becomes the result of the `yield` expression. Those are two separate values at two different points in time. [2]

Drive `checkProduct("42")` below — pick `200`, `503`, or `404` when paused to watch the value you pass to `.next()` steer the generator:

<div data-interactive="yield-trace" data-scenario="two-way"></div>

Passing an argument to the very first `.next()` does nothing because the generator isn't paused at a `yield` yet. Pass initial inputs as function parameters instead. Later calls pick up where the function paused instead of starting over. [1][2]

TypeScript's `Generator<TYield, TReturn, TNext>` types those three channels — here `string` URLs going out, a `string` summary on return, and a `number` HTTP status coming back in — without changing how JavaScript executes the generator. [3]

## Ending or interrupting an iterator

While paused at a `yield`, `.return(value)` exits early as if the generator had run `return value` there, and `.throw(error)` throws `error` at that pause point. A surrounding `try/catch` can catch the error and keep yielding; otherwise the error escapes and closes the generator. [1][2]

<div data-interactive="yield-trace" data-scenario="interrupt"></div>

`finally` has two gotchas: calling `.return()` before the first `.next()` never enters the body, so `finally` never runs; and once suspended inside a `try`, a `finally` block can itself `yield`, returning `done: false` until the caller advances it again: [1][2]

```ts
function* withYieldingFinally() {
  try {
    yield "step 1";
    return "finished";
  } finally {
    console.log("entering finally");
    yield "still cleaning up";
  }
}

// Caveat 1: .return() before the first .next() skips the body and `finally`
const neverStarted = withYieldingFinally();
console.log(neverStarted.return("done")); // { value: "done", done: true } (nothing logged)

// Caveat 2: a `yield` inside `finally` defers `done: true`
const started = withYieldingFinally();
console.log(started.next());         // { value: "step 1", done: false }
console.log(started.return("done")); // logs "entering finally" -> { value: "still cleaning up", done: false }
console.log(started.next());         // { value: "done", done: true }
```

## `yield*` delegates, then produces a result

`yield iterable` yields that object as a single value. `yield* iterable` instead obtains its iterator and delegates iteration to it: [4]

```ts
function* withoutStar() {
  yield [1, 2]; // yields one value: the array itself
}

function* withStar() {
  yield* [1, 2]; // delegates to [1, 2][Symbol.iterator](): yields 1, then 2
}

console.log([...withoutStar()]); // [[1, 2]]
console.log([...withStar()]);    // [1, 2]
```

`yield*` also forwards `.next()`, `.return()`, and `.throw()` to the inner iterator (when it implements them), and the `yield*` expression evaluates to the inner iterator's final return value: [4]

```ts
function* fetchStatus(url: string): Generator<string, number, number> {
  const status = yield url;
  return status;
}

function* loadCatalog(): Generator<string, string, number> {
  const status = yield* fetchStatus("/api/products");
  return status === 200 ? "loaded catalog" : `failed (HTTP ${status})`;
}

const delegated = loadCatalog();
console.log(delegated.next());    // { value: "/api/products", done: false }
console.log(delegated.next(200)); // { value: "loaded catalog", done: true }
```

`fetchStatus`'s returned `200` becomes `status` inside `loadCatalog`; it is not another yielded value. [4]

## Redux Saga supplies the interpreter

A plain generator never awaits a Promise or schedules concurrent work. It only pauses and hands a value to its caller. [1][5]

Redux Saga supplies the driver. Its `call(fn, ...args)` returns a plain object describing a call instead of invoking `fn` right away, whereas `yield fn()` runs `fn` before the generator even pauses: [5]

```ts
const getProducts = async (url: string) => {
  console.log(`fetching ${url}`);
  return ["kettle", "toaster"];
};

// Plain instruction object — nothing runs until a runner interprets it
const call = <Args extends ReadonlyArray<unknown>, Result>(
  fn: (...args: Args) => Promise<Result>,
  ...args: Args
) => ({ type: "CALL" as const, fn, args });

function* eagerSaga(url: string) {
  yield getProducts(url); // runs getProducts(url) BEFORE `yield` pauses
}

function* declarativeSaga(url: string) {
  yield call(getProducts, url); // yields { type: "CALL", fn, args } — nothing runs yet
}

console.log(eagerSaga("/api/products").next());
// logs "fetching /api/products" -> { value: Promise, done: false }

console.log(declarativeSaga("/api/products").next());
// no log -> { value: { type: "CALL", fn: getProducts, args: ["/api/products"] }, done: false }
```

A minimal Saga-style interpreter shows why the middleware drives everything and why Redux Saga's documented error-handling examples use ordinary `try/catch` around yields: when an awaited call rejects, the runner resumes the generator through `.throw(error)`: [5][6]

<div data-interactive="yield-trace" data-scenario="saga"></div>

Here is the loop behind that trace:

```ts
type CallInstruction = {
  readonly type: "CALL";
  readonly fn: (...args: Array<any>) => Promise<unknown>;
  readonly args: ReadonlyArray<unknown>;
};

const call = <Args extends ReadonlyArray<unknown>, Result>(
  fn: (...args: Args) => Promise<Result>,
  ...args: Args
): CallInstruction => ({ type: "CALL", fn, args });

async function runSaga<T>(saga: () => Generator<CallInstruction, T, any>): Promise<T> {
  const gen = saga();
  let step = gen.next();

  while (!step.done) {
    const instruction = step.value;
    try {
      const result = await instruction.fn(...instruction.args);
      step = gen.next(result); // send resolved value back into the paused `yield`
    } catch (error) {
      step = gen.throw(error); // inject rejection at the paused `yield`
    }
  }

  return step.value;
}
```

Scheduling, cancellation, and concurrency all live in the middleware. [5][6]

## Effect uses delegation to recover a typed value

Effect also separates describing work from running it. An `Effect.Effect<A, E, R>` describes a computation with success value `A`, expected failure `E`, and required services `R`, and the Effect runtime executes it: [7]

<div data-interactive="yield-trace" data-scenario="effect-gen"></div>

Because `Effect.gen` defers calling the generator function until execution, running the same `Effect` twice creates two fresh generators instead of replaying an exhausted iterator, while its type combines every yielded error and service requirement: [7][8][9]

```ts
import { Effect } from "effect";

let runs = 0;

const fetchProduct = (id: string) =>
  Effect.sync(() => {
    runs += 1;
    return { id, sku: "KTL-1", name: "Kettle" };
  });
const fetchStock = (_sku: string) => Effect.succeed(7);

const program = Effect.gen(function* () {
  const product = yield* fetchProduct("42");
  const stock = yield* fetchStock(product.sku);
  return `run #${runs} — ${product.name}: ${stock} left`;
});

console.log(runs);                    // 0 — generator has not been called yet
console.log(Effect.runSync(program)); // "run #1 — Kettle: 7 left"
console.log(Effect.runSync(program)); // "run #2 — Kettle: 7 left"
```

The inferred type of `program` is `Effect.Effect<string, never, never>`: a string, no expected failures, and no required services. `never` in the error channel still allows defects and interruption. [7][8]

Why `yield*` instead of `yield`? In TypeScript, every plain `yield` inside one generator shares the same `TNext` type, so two yields in the same function cannot easily return two different types. Delegating with `yield*` uses each delegated iterator's own `TReturn` type instead. In the checked Effect 4.2.0 source, an Effect's `[Symbol.iterator]()` creates a `SingleShotGen`: it yields the Effect itself once, then completes with the value sent back in. [9]

```ts
import { Effect } from "effect";

// Simplified shape of Effect 4.2.0's `Utils.SingleShotGen`
class SingleShotGen<Self, Out> implements Iterator<Self, Out, Out> {
  private done = false;
  constructor(private value: Self) {}

  next(resumeValue?: Out): IteratorResult<Self, Out> {
    if (this.done) {
      // Second call: complete with the runtime's value.
      // `yield*` evaluates to this return value, typed as `Out`.
      return { value: resumeValue as Out, done: true };
    }
    this.done = true;
    // First call: hand the Effect description out to the runtime.
    return { value: this.value, done: false };
  }
}

// Stepping a real Effect's iterator by hand shows the same two-step handshake:
const eff = Effect.succeed(100);
const it = eff[Symbol.iterator]();

const first = it.next();     // { value: eff, done: false }  -> Effect goes out
const second = it.next(100); // { value: 100, done: true }   -> 100 becomes the `yield*` result
console.log(first.value === eff, first.done);   // true, false
console.log(second.value, second.done);         // 100, true
```

## The error boundary is different

An expected Effect failure does **not** arrive as a JavaScript exception thrown into the suspended generator. In Effect 4.2.0's `fromIteratorUnsafe`, a failed Effect short-circuits and returns the failure directly without calling `iterator.throw(...)` or `iterator.return(...)`. Both `try/catch` and JavaScript `finally` inside `Effect.gen` are skipped on a typed failure. Compare **Fail with HttpError(503)** against **Succeed with 200 OK** below: [8][9]

<div data-interactive="yield-trace" data-scenario="effect-fail"></div>

To branch on a typed failure inside `Effect.gen` instead of outside with `Effect.catch`, wrap the step in `Effect.result`: [8][9]

```ts
import { Effect, Result } from "effect";

class HttpError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`HTTP ${status}`);
    this.status = status;
  }
}

const withResult = Effect.gen(function* () {
  const outcome = yield* Effect.result(Effect.fail(new HttpError(503)));
  return Result.isSuccess(outcome)
    ? outcome.success
    : `Fallback: ${outcome.failure.message}`;
});

console.log(Effect.runSync(withResult)); // "Fallback: HTTP 503"
```

Neither `Effect.catch` nor `Effect.result` is a blanket handler for defects and interruption. For cleanup that must run on success, typed failure, defect, and interruption, attach `Effect.ensuring` or `Effect.acquireRelease` instead of relying on JavaScript `finally`. [8][9]

Putting all three side by side:

| Aspect | Plain JS generator | Redux Saga | `Effect.gen` |
| --- | --- | --- | --- |
| **What gets yielded** | Any value | Plain effect descriptors (`call`, `put`, `fork`) | `Effect<A, E, R>` via `yield*` (`SingleShotGen`) |
| **Who drives `.next()`** | Your caller code | Saga middleware | Effect fiber runtime |
| **Resumed value typing** | One `TNext` for the whole generator | Untyped or manually annotated `yield` | Per-step `A` via `yield*` return type |
| **Expected failures** | Caller may inject via `.throw()` | Middleware calls `.throw()`, so `try/catch` works | Runtime short-circuits; handle with `Effect.catch` / `Effect.result` |
| **Cleanup on early exit** | `finally` only if `.return()` runs while suspended | `finally` plus middleware cancellation check | `Effect.ensuring` / `Effect.acquireRelease` / `Scope` |
| **Reusability** | Single-use iterator | Call the generator function again per task | Lazy Effect; every run creates a fresh generator |

The split is simple: **generators pause and resume a function; the runtime decides what yielded values, failures, and cleanup mean.**

## Limitations

Evidence cutoff: **2026-12-16**. This covers synchronous JavaScript generators, not `async function*` or a full concurrency comparison. Examples received bounded Bun runtime checks, not a full application test. Effect source was inspected in the hoisted `node_modules/effect` package, version 4.2.0; the app declares that exact dependency. Internal implementation details and moving documentation may change.

## Sources

Primary references checked on 2026-12-16:

1. [MDN: `function*`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/function*)
2. [MDN: `yield`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/yield)
3. [TypeScript: stricter generator typing](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-3-6.html#stricter-generators)
4. [MDN: `yield*`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/yield*)
5. [Redux Saga: declarative effects](https://redux-saga.js.org/docs/basics/DeclarativeEffects/)
6. [Redux Saga: error handling](https://redux-saga.js.org/docs/basics/ErrorHandling/)
7. [Effect 4: the Effect type](https://effect.website/docs/v4/getting-started/the-effect-type/)
8. [Effect 4: using generators](https://effect.website/docs/v4/getting-started/using-generators/) and [expected errors](https://effect.website/docs/v4/error-management/expected-errors/)
9. Effect 4.2.0 packaged source, checked locally: [`Effect.ts`](https://unpkg.com/effect@4.2.0/src/Effect.ts), [`internal/core.ts`](https://unpkg.com/effect@4.2.0/src/internal/core.ts), [`Utils.ts`](https://unpkg.com/effect@4.2.0/src/Utils.ts), and [`internal/effect.ts`](https://unpkg.com/effect@4.2.0/src/internal/effect.ts), especially `gen` and `fromIteratorUnsafe`; [resource finalization API](https://effect.website/docs/v4/api/effect/Effect#ensuring).
