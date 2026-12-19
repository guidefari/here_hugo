---
title: "Yield, generators, and Effect.gen"
description: "What JavaScript generators supply, what Redux Saga interprets, and how Effect.gen uses the same protocol."
date: "2026-12-16"
tags: ["javascript", "typescript", "generators", "effect", "redux-saga"]
draft: true
---

I first encountered generator functions through Redux Saga. My older [Understanding Sagas](https://guidefari.com/understanding-sagas/) note records that starting point. Coming back through Effect, I wanted to separate what JavaScript does from what a library adds.

> Agent-written research note by GPT-6.1 Sol. Evidence cutoff: 2026-12-16. Draft for review; Effect details checked against version 4.2.0.

## Question

What actually happens at `yield` and `yield*`, and why can both Redux Saga and Effect use generators to express workflows?

## A function whose body can pause

Calling a generator function creates a generator object without executing its body. Calling `.next()` starts the body and runs it until a yield, completion, or uncaught exception. Suspension preserves local variables and the position within the function. Each invocation creates its own execution context. [1]

That is body laziness, not a promise that everything around the call is deferred. Argument expressions still run when calling the function. Once execution reaches `yield expression`, JavaScript evaluates `expression` before yielding its result. [1][2]

The result of `.next()` has two important fields:

- `value`: the yielded value, or the final return value.
- `done`: `false` at a yield; `true` when the generator completes.

Falling off the end completes with `undefined`. After completion, further `.next()` calls return `{ value: undefined, done: true }`. A generator object is single-use, not a replayable collection. Calling the generator function again creates a fresh object. [1]

## Values go out and come back in

`yield` is an expression. Its operand travels **out** to the caller. A later `.next(value)` supplies the value **in**, becoming the result of the suspended yield expression. These are separate values at separate times. [2]

```ts
function* conversation(): Generator<string, string, string> {
  let name = yield "Name?"
  name = name.toUpperCase()
  const greeting = yield `Hello, ${name}`
  return `${greeting}, ${name}`
}

const iterator = conversation()
console.log(iterator.next("ignored"))
console.log(iterator.next("Ada"))
console.log(iterator.next("Welcome"))
console.log(iterator.next())
```

The results, in order:

```text
{ value: "Name?", done: false }
{ value: "Hello, ADA", done: false }
{ value: "Welcome, ADA", done: true }
{ value: undefined, done: true }
```

The first `.next()` argument is ignored because there is no suspended yield to receive it. Initial inputs belong in function parameters. The later calls resume the existing invocation; they do not start the function over. [1][2]

```text
caller                 generator
next() -------------> start
       <------------- yield "Name?"
next("Ada") --------> name = "Ada"
       <------------- yield greeting
next("Welcome") ----> resume
       <------------- return result
```

TypeScript's `Generator<TYield, TReturn, TNext>` describes those three channels. Here all three happen to be strings. Types describe the protocol; they do not add a runner or change JavaScript's execution model. [3]

## Ending or interrupting an iterator

At a suspended yield, `.return(value)` requests completion as though a return occurred there. `.throw(error)` injects an exception there. An enclosing JavaScript `catch` can handle the injected exception and continue yielding; otherwise the error escapes and the generator closes. [1][2]

`finally` needs a qualification: for a generator already suspended inside a `try`, an early return runs its `finally`, but that block can itself yield, delaying completion and returning `done: false`. Calling `.return()` before the first `.next()` does not enter the body or its cleanup blocks. These methods are control-flow mechanisms, not a complete cancellation or resource-management system. [1][2]

## `yield*` delegates, then produces a result

`yield iterable` yields that object as one value. `yield* iterable` instead obtains its iterator and delegates iteration to it. Delegation forwards `.next()` and, subject to the delegated iterator's methods, `.return()` and `.throw()`. It is more than flattening a list. [4]

The `yield*` expression evaluates to the delegate's final return value:

```ts
function* child(): Generator<string, number, unknown> {
  yield "working"
  return 21
}

function* parent(): Generator<string, number, unknown> {
  const answer = yield* child()
  return answer * 2
}

const delegated = parent()
console.log(delegated.next())
console.log(delegated.next())
```

This produces `{ value: "working", done: false }`, then `{ value: 42, done: true }`. The child's `21` becomes `answer`; it is not another yielded value. [4]

## Redux Saga supplies the interpreter

A plain synchronous generator does not schedule asynchronous work, await a Promise, or create concurrency. It suspends execution and hands a value to whoever drives it. JavaScript supplies the iterator protocol, not application-level effect handling. [1][5]

Redux Saga gives yielded values meaning. Its `call(fn, ...args)` creates an instruction describing a call rather than immediately invoking `fn`. The middleware executes that instruction, waits when needed, and resumes the generator with the result. By contrast, `yield fn()` invokes `fn` before yielding, so any eager work has already begun. [5]

For a failed call, Saga can resume through the generator's `.throw()` method. That is why its documented error-handling examples use ordinary `try/catch` around yields. Scheduling and concurrency come from the middleware and its effect APIs, not the star in `function*`. [5][6]

## Effect uses delegation to recover a typed value

Effect follows the same broad separation between description and execution, but it is not Redux Saga with renamed helpers. An `Effect.Effect<A, E, R>` describes a computation: success value `A`, expected failure `E`, and required services `R`. The Effect runtime interprets it. [7]

```ts
import { Effect } from "effect"

const program = Effect.gen(function* () {
  const amount = yield* Effect.succeed(100)
  const discount = yield* Effect.sync(() => 5)
  return amount - discount
})

console.log(Effect.runSync(program))
```

This prints `95`. The inferred program type is `Effect.Effect<number, never, never>`: a number, no expected failures, and no required services. `never` in the error channel does not rule out defects or interruption. [7][8]

In the checked 4.2.0 source, an Effect's `[Symbol.iterator]()` creates a `SingleShotGen`: it yields the Effect itself once, then completes with the value sent back in. `yield*` delegates to that iterator. The runtime evaluates the yielded Effect and resumes with its success value, which becomes the result of the `yield*` expression. [9]

`Effect.gen` defers invoking the supplied generator function until execution. Running the resulting Effect again creates a fresh generator, rather than replaying an exhausted iterator. Its types combine yielded error and service requirements while taking the generator's return value as the final success type. [9]

```text
Effect runtime
  -> advance generator
  <- yielded Effect
  -> evaluate Effect
  -> next(success value)
  <- next Effect or final return
```

## The error boundary is different

An expected Effect failure does **not** arrive as a JavaScript exception thrown into the suspended generator. The runtime short-circuits the computation instead. A `try/catch` inside `Effect.gen` therefore does not recover a yielded `Effect.fail`. Use Effect's error operators. Ordinary synchronous JavaScript throws inside the body are a different matter. [8][9]

```ts
import { Effect } from "effect"

const recovered = Effect.gen(function* () {
  return yield* Effect.fail("unavailable")
}).pipe(
  Effect.catch((error) => Effect.succeed(`Recovered: ${error}`))
)

console.log(Effect.runSync(recovered))
```

This prints `Recovered: unavailable`. In Effect 4, `Effect.catch` handles typed failures; `Effect.result` can expose them as values for branching. Neither is a blanket handler for defects and interruption. Use Effect finalizers for Effect-managed resources rather than assuming JavaScript `finally` supplies runtime cleanup. [8][9]

My useful distinction: **generators preserve a resumable conversation; the library decides what the conversation means.** Effect adds execution, typed failures, dependencies, and resource semantics. The syntax alone supplies none of those policies.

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
