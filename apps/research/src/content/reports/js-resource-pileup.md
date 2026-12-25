---
title: "JavaScript memory leaks, wasted work, and garbage collection"
description: "Leaks, wasted work and late cleanup are three different problems. Small programs that show each one, and what V8, SpiderMonkey and JavaScriptCore do about them."
date: "2026-12-23"
tags: ["javascript", "memory", "garbage-collection", "effect"]
draft: false
---

> Agent-written research note by Claude. Evidence cutoff: 23 December 2026. Ran on Node 24.22.3 (V8), Bun 1.4.4 (JavaScriptCore) and Chromium 158 on Linux. SpiderMonkey claims come from its documentation. I did not run anything in Firefox or Safari.

## Question

[Day 2 of the Effect series](https://guidefari.com/effect-pilled-day-2-cancellation/) jokes "Memory leak type beat" about a request that finishes after the user has left. Is that a memory leak? If not, what is one, where do apps create them, and what can the garbage collector do about it?

## Three problems that look alike

| Problem          | What happens                                                   | Does it grow?                              | Who can fix it              |
| ---------------- | -------------------------------------------------------------- | ------------------------------------------ | --------------------------- |
| **Leak**         | Something still points to a value the app will never use again | Yes, each time the user repeats the action | Only your code              |
| **Wasted work**  | A request or timer runs on after its result stopped mattering  | No, it ends by itself                      | Your code, by cancelling    |
| **Late cleanup** | Nothing points to the value, but the collector has not run yet | Rises and falls                            | The engine, in its own time |

Garbage collectors do not know whether an app will use a value again. Instead, they start from values the runtime knows are live (globals, module variables, the active call stack, and registered callbacks) and follow every reference outward. Anything still reachable stays in memory, so leaks happen when code leaves an unwanted reference behind. [1][2]

[Day 2](https://guidefari.com/effect-pilled-day-2-cancellation/)'s request is **wasted work**. Once it settles, the request and its callbacks can be collected. It would become a leak only if something long-lived kept a reference to the result.

## What I measured

Each script in `apps/research/examples/resource-pileup` runs the same `WeakRef` harness (or a Chromium DOM loop for detached nodes): allocate 100 views, run a pattern against them, force garbage collection, and count how many `WeakRef.deref()` calls still return an object.

Start with the plain harness below, then pick a scenario to watch its code slot in and compare the leaking and fixed variants:

<div data-interactive="pileup-lab"></div>

## Wasted work is a different fix

The sixth example starts five requests and leaves after 40 ms:

```text
leave without aborting: 5 finished, 0 stopped early
abort on leaving:       0 finished, 5 stopped early
```

Aborting closed the connection, and the server stopped because it was listening for that. A server that ignores the disconnect would finish the work anyway. For a step-by-step walkthrough of how cancellation stops that wasted work in both plain TypeScript and Effect, see [Day 2 of the Effect series](https://guidefari.com/effect-pilled-day-2-cancellation/).

## Which user habits build it up

| The user                                 | What can pile up                                                   |
| ---------------------------------------- | ------------------------------------------------------------------ |
| Moves between pages in a single-page app | Listeners, observers and stores that outlive the page              |
| Types quickly in search                  | Requests (wasted work), and every result if the cache has no limit |
| Opens and closes panels                  | Detached DOM, and listeners on `window` or `document`              |
| Leaves a tab open all day                | Intervals, logs, and socket messages kept in an array              |
| Loses Wi-Fi again and again              | A new socket each time, if the old one keeps its handlers          |
| Uses back and forward                    | A whole page may be kept in the back/forward cache, on purpose     |
| Switches to another tab                  | The browser may freeze or discard the page [5]                     |

These rows describe where to look in a real app; the interactive harness above is what I actually measured. The back/forward cache is not a leak, but open connections can stop a page from using it. [6]

## A cleanup checklist, by owner

Every resource needs one clear owner whose lifetime controls when it is released. Prefer Effect's `Scope` and `Layer` primitives so acquisition and release sit next to each other; at non-Effect DOM or runtime boundaries, pair setup with an `AbortController` or explicit teardown function.

### 1. Screen or component

**Owns:** listeners, observers (`ResizeObserver`, `IntersectionObserver`, `MutationObserver`), timers, animation frames, and requests only this view needs.

In Effect, attach listeners and observers with `Effect.acquireRelease` and fork view-local timers or fetches with `Effect.forkScoped`. Closing the view's `Scope` disconnects every observer and interrupts every forked fiber at once:

```ts
import { Effect, Schedule } from "effect";

const mountScreen = (
  el: HTMLElement,
  onResize: () => void,
  refresh: Effect.Effect<void>,
) =>
  Effect.gen(function* () {
    yield* Effect.acquireRelease(
      Effect.sync(() => {
        const observer = new ResizeObserver(onResize);
        observer.observe(el);
        return observer;
      }),
      (observer) => Effect.sync(() => observer.disconnect()),
    );

    yield* refresh.pipe(
      Effect.repeat(Schedule.spaced("30 seconds")),
      Effect.forkScoped,
    );
  });
```

In plain TypeScript, create one `AbortController` when the view mounts, pass `{ signal: controller.signal }` to `fetch` and `addEventListener`, and run `controller.abort()` alongside `clearInterval` and `observer.disconnect()` in the same teardown function.

### 2. Session

**Owns:** WebSockets, event subscriptions, web workers, and `MessagePort`s.

Always close or release the previous instance before opening its replacement (for example on reconnect). In Effect, serialize reconnects with a `Semaphore`, store the active closeable `Scope` in a `Ref`, and close the old scope before acquiring the next one (with a finalizer on the parent scope when the session ends):

```ts
import { Effect, Exit, Ref, Scope, Semaphore } from "effect";

const connectSocket = (url: string) =>
  Effect.acquireRelease(
    Effect.sync(() => new WebSocket(url)),
    (socket) => Effect.sync(() => socket.close()),
  );

const makeReconnector = (url: string) =>
  Effect.gen(function* () {
    const gate = yield* Semaphore.make(1);
    const current = yield* Ref.make<Scope.Closeable | undefined>(undefined);

    const closeCurrent = Ref.getAndSet(current, undefined).pipe(
      Effect.flatMap((prev) =>
        prev !== undefined ? Scope.close(prev, Exit.succeed(undefined)) : Effect.void,
      ),
    );

    const reconnect = gate.withPermits(1)(
      Effect.gen(function* () {
        yield* closeCurrent;
        const next = yield* Scope.make();
        const socket = yield* connectSocket(url).pipe(
          Scope.provide(next),
          Effect.onError(() => Scope.close(next, Exit.succeed(undefined))),
        );
        yield* Ref.set(current, next);
        return socket;
      }),
    );

    yield* Effect.addFinalizer(() => gate.withPermits(1)(closeCurrent));
    return { reconnect };
  });
```

### 3. App

**Owns:** caches, in-memory logs, and singletons.

Give every app-lived collection an explicit size or time bound when you create it. In Effect, construct a bounded `Cache.makeWith` in the owning `Layer` and avoid caching transient failures (`timeToLive` returns `0` on failure):

```ts
import { Cache, Effect, Exit } from "effect";

const makeResultCache = <E>(load: (query: string) => Effect.Effect<string, E>) =>
  Cache.makeWith(load, {
    capacity: 100,
    timeToLive: (exit) => (Exit.isSuccess(exit) ? "5 minutes" : 0),
  });
```

Use a native `WeakMap` only when the key is an object owned elsewhere (like a DOM node or request object). It does not accept string keys.

### 4. Server request

**Owns:** HTTP response bodies, streams, file handles, and database connections.

Consume or cancel every response body before the handler returns. Undici's documentation warns that Node collects less eagerly than a browser, so leaving an unread response body for GC can hold a connection open and stall the pool. [7]

In Effect, wrap the fetch in `Effect.acquireUseRelease` with a typed error so the fiber's `AbortSignal` cancels in-flight requests and the release step safely cancels an unread body (using `Effect.tryPromise(...).pipe(Effect.ignore)` so a rejected `cancel()` never turns into a defect):

```ts
import { Effect, Schema } from "effect";

class FetchFailed extends Schema.TaggedError<FetchFailed>()("FetchFailed", {
  url: Schema.String,
  cause: Schema.Unknown,
}) {}

const fetchStatus = (url: string) =>
  Effect.acquireUseRelease(
    Effect.tryPromise({
      try: (signal) => fetch(url, { signal }),
      catch: (cause) => new FetchFailed({ url, cause }),
    }),
    (res) => Effect.succeed(res.status),
    (res) => {
      const body = res.bodyUsed ? null : res.body;
      return body === null
        ? Effect.void
        : Effect.tryPromise(() => body.cancel()).pipe(Effect.ignore);
    },
  );
```

In plain TypeScript, use `try { ... } finally { if (!res.bodyUsed) await res.body?.cancel(); }`.

**For every resource above, ask:** what is the longest-lived thing that points to it, and which line breaks that reference?

## Where Effect helps, and where it cannot

`Effect.acquireRelease` puts cleanup right next to setup and guarantees it runs on success, failure, or fiber interruption. In the seventh example (`07-effect-scope.mjs`), interrupting the fiber removed every listener and left 0 of 100 screens alive in Node (and 1–3 stack stragglers in Bun).

Interrupting the exact same fiber did **nothing** when the listener was added manually inside `Effect.sync`: all 100 screens stayed pinned. Interruption only runs finalizers you registered with Effect; it cannot guess about side effects you hid inside `Effect.sync`.

```ts
import { Effect, Fiber } from "effect";

// Cleaned up automatically on success, failure, or interruption (0 / 100 leaked)
const watchScoped = (app: EventTarget, onResize: () => void) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      app.addEventListener("resize", onResize);
      return onResize;
    }),
    (listener) => Effect.sync(() => app.removeEventListener("resize", listener)),
  );

// Finalizer never registered — interrupting the fiber leaves the listener behind (100 / 100 leaked)
const watchLeaking = (app: EventTarget, onResize: () => void) =>
  Effect.sync(() => {
    app.addEventListener("resize", onResize);
  });

const program = Effect.gen(function* () {
  const fiber = yield* Effect.scoped(
    watchScoped(app, onResize).pipe(Effect.andThen(Effect.never)),
  ).pipe(Effect.forkDetach);
  yield* Fiber.interrupt(fiber); // runs removeEventListener
});
```

`AbortSignal` has the same boundary: aborting only signals intent, and the callee still has to listen for it and clean up.

One platform subtlety to watch for: a combined signal from `AbortSignal.any` is held weakly by its input signals, **except** while someone has an active listener on it, when the DOM standard requires keeping it alive. [8] A listener on a signal combined with a long-lived `appShutdown.signal` therefore stays pinned until removed or aborted:

```ts
const combined = AbortSignal.any([request.signal, appShutdown.signal]);
const onAbort = () => cleanup();

// Keeps `combined` (and `onAbort`) reachable via `appShutdown.signal` until removed
combined.addEventListener("abort", onAbort, { once: true });

// Remove when the request finishes normally so it does not linger until shutdown
combined.removeEventListener("abort", onAbort);
```

## How the three engines collect

Every JavaScript engine frees memory with a **tracing, generational** garbage collector. Three terms explain almost everything in the table below:

- **Roots** are values the engine *knows* are still in use right now without checking anything else: global objects (`window`, `globalThis`), module-level variables, local variables on the current call stack, and runtime-held callbacks (such as active timers or registered event listeners).
- **Tracing** is how the collector finds live memory: it starts from those roots, follows every reference outward (object properties, array items, captured closure variables), and marks every object it reaches as live. Anything the walk never visits is unreachable and gets freed.
- **Generations** split the heap by age. Most objects die right after they are created (temporary arrays, render objects, parsed JSON), so engines check newly allocated objects often and scan long-lived objects much less frequently.

| Dimension | V8 (Chrome, Edge, Node) | SpiderMonkey (Firefox) | JavaScriptCore (Safari, Bun) |
| --- | --- | --- | --- |
| **Short-lived objects** | Copies surviving new objects into a fresh region and discards the rest at once [1] | Allocates new objects in a small nursery and promotes survivors to the main heap [9] | Leaves objects in place in memory and marks live ones without copying [10] |
| **Avoiding UI freezes** | Splits marking across background threads while JS runs; falls back to small pause slices [1] | Breaks collection into short pause slices, doing part of the work on background threads [9] | Runs most of the marking walk on background threads while JS keeps running [10][11] |
| **Defragmenting memory** | Slides surviving objects together to close gaps when fragmentation grows [1] | Rarely moves objects, mostly under memory pressure [9] | Never moves objects to close gaps [10] |
| **Scanning the call stack** | Not covered here | Tracks exact pointer slots on the stack [9] | Treats anything on the stack that *looks* like a heap address as a live reference, which can keep a few dead objects alive briefly [10][11] |

That last row is why 1–3 objects occasionally survived a forced GC in Bun despite having no JavaScript reference left. It is the best explanation from JSC's docs for those stragglers, not something I traced inside JSC.

**What this means for app code: almost nothing.** Every leak in the lab leaked in both engines I ran. Fix references, not collectors.

`WeakRef` and `FinalizationRegistry` do not replace explicit cleanup. V8's own guide warns against code that depends on the collector running at a predictable time. [12] Using `WeakRef` in a test harness to observe whether an object can be freed is fair; closing a socket from a finalizer is not.

## How to measure it

### In the browser (Chrome DevTools snapshot comparison)

A sawtooth memory graph is normal: memory rises while you allocate and drops whenever the engine decides to collect. To prove a real leak instead of late cleanup:

1. Open **DevTools → Memory → Heap snapshot**, click the **trash-can icon** (Collect garbage), and take **Snapshot 1** after doing the action once so one-time caches warm up.
2. Perform the suspected action **10 times** and undo it each time (for example, open and close a modal or switch tabs back and forth 10 times).
3. Click the **trash-can icon** again and take **Snapshot 2**.
4. Switch Snapshot 2's view dropdown from **Summary** to **Comparison** (comparing against Snapshot 1) and sort by **# Delta**. Look for constructors showing `+10` (or type `Detached` into the class filter to spot detached DOM subtrees immediately).
5. Select one leaked object and inspect the **Retainers** pane at the bottom. Follow the shortest **Distance** path upward until you hit something long-lived (`Window`, an `EventTarget`, a module `Map`, or a closure `context`). The edge right below that long-lived object is the reference your code forgot to break. [4]

### In CI or unit tests (Node / Bun `WeakRef` regression check)

You do not have to hunt leaks manually in DevTools. Run the suspect open/close lifecycle in a loop with a `WeakRef`, force a collection (`node --expose-gc` or `Bun.gc(true)`), and assert that `deref()` returns `undefined`:

```ts
const assertNoLeak = (mount: (view: object) => () => void, forceGc: () => void) => {
  const refs: Array<WeakRef<object>> = [];
  for (let i = 0; i < 50; i++) {
    const view = { i, payload: new Array(10_000) };
    refs.push(new WeakRef(view));
    const teardown = mount(view);
    teardown();
  }

  forceGc();
  const leaked = refs.filter((ref) => ref.deref() !== undefined).length;
  // Expect 0 in Node (V8); allow a small stack-scan tolerance in Bun if needed
  if (leaked > 0) {
    throw new Error(`Expected 0 retained views after teardown, found ${leaked}`);
  }
};

// Node (--expose-gc): assertNoLeak(mountWidget, () => globalThis.gc?.());
// Bun:                assertNoLeak(mountWidget, () => Bun.gc(true));
```

`performance.measureUserAgentSpecificMemory()` can estimate whole-page memory in production telemetry, but only on cross-origin isolated pages (`COOP`/`COEP` headers enabled). [13]

## Limitations

- SpiderMonkey was not run. Its column is from documentation, which can lag the code.
- The V8 article is from 2019 and the WebKit articles are from 2017 and 2022. The broad design is stable, but the details may have moved.
- Forced collection shows what _can_ be collected. It says nothing about when that would happen in real use.
- Not tested: workers and message ports, WebSockets, observers, streams, file handles, native addons, animation frames. For these the checklist follows the same reasoning, not a measurement.
- No production app was profiled.

## Sources

All read on 23 December 2026.

1. V8, [Trash talk: the Orinoco garbage collector](https://v8.dev/blog/trash-talk)
2. MDN, [Memory management](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Memory_management)
3. ECMAScript, [PerformPromiseThen](https://tc39.es/ecma262/multipage/control-abstraction-objects.html#sec-performpromisethen)
4. Chrome DevTools, [Record heap snapshots](https://developer.chrome.com/docs/devtools/memory-problems/heap-snapshots)
5. Chrome, [Page Lifecycle API](https://developer.chrome.com/docs/web-platform/page-lifecycle-api)
6. web.dev, [Back/forward cache](https://web.dev/articles/bfcache)
7. Undici, [Garbage collection](https://undici.nodejs.org/#/?id=garbage-collection)
8. DOM Standard, [Garbage collection of abort signals](https://dom.spec.whatwg.org/#abort-signal-garbage-collection)
9. Firefox source docs, [SpiderMonkey garbage collector](https://firefox-source-docs.mozilla.org/js/gc.html)
10. WebKit, [Understanding garbage collection in JavaScriptCore from scratch](https://webkit.org/blog/12967/understanding-gc-in-jsc-from-scratch/)
11. WebKit, [Introducing Riptide](https://webkit.org/blog/7122/introducing-riptide-webkits-retreating-wavefront-concurrent-garbage-collector/)
12. V8, [Weak references and finalizers](https://v8.dev/features/weak-references)
13. MDN, [measureUserAgentSpecificMemory](https://developer.mozilla.org/en-US/docs/Web/API/Performance/measureUserAgentSpecificMemory)
