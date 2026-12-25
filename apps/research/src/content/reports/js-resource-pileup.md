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

Garbage collectors do not know whether an app will use a value again. They trace from roots and keep every value still reachable through a live reference, so leaks happen when code leaves an unwanted reference behind. [1][2]

[Day 2](https://guidefari.com/effect-pilled-day-2-cancellation/)'s request is **wasted work**. Once it settles, the request and its callbacks can be collected. It would become a leak only if something long-lived kept a reference to the result.

<figure class="diagram" aria-labelledby="pileup-caption">
<p class="diagram-title">How a forgotten listener keeps a closed screen alive</p>
<div class="d-lanes">
<div class="d-lane">
<p class="d-lane-name">Listener left behind — leaks</p>
<ol class="d-flow has-edges">
<li class="d-node is-plain"><em class="d-tag">GC root</em><b><code>window</code></b><span>Lives as long as the tab</span></li>
<li class="d-edge">holds</li>
<li class="d-node"><em class="d-tag">Listener</em><b>resize handler</b><span>Registered when the screen opened</span></li>
<li class="d-edge">closes over</li>
<li class="d-node"><em class="d-tag">Retained</em><b>Closed screen</b><span>And its 10,000 rows stay in memory</span></li>
</ol>
</div>
<div class="d-lane">
<p class="d-lane-name">Listener removed on close — freed</p>
<ol class="d-flow has-edges">
<li class="d-node is-plain"><em class="d-tag">GC root</em><b><code>window</code></b><span>Lives as long as the tab</span></li>
<li class="d-boundary">link cut</li>
<li class="d-node is-sealed"><em class="d-tag">Unreachable</em><b>Closed screen</b><span>Collected along with its 10,000 rows</span></li>
</ol>
</div>
</div>
<figcaption id="pileup-caption">The garbage collector traces from live roots like <code>window</code>. Removing the listener breaks the path to the closed screen, so the screen and its rows become unreachable and can be collected.</figcaption>
</figure>

## What I measured

To test common leak patterns without a full app, each script in `apps/research/examples/resource-pileup` runs the same harness:

1. Allocate 100 plain objects (`{ index, rows: new Array(10_000) }`) to stand in for opened-and-closed views, keeping only a `WeakRef` to each one.
2. Run a leak pattern (or its cleanup) against each object, then drop all local variables.
3. Force garbage collection (`--expose-gc` in Node, `Bun.gc(true)` in Bun) and count how many `ref.deref()` calls still return the object.

**100** means every object stayed pinned in memory. **0** means every object was freed.

| Pattern  | Test case                                                             | Node (V8) | Bun (JSC) | Outcome      |
| -------- | --------------------------------------------------------------------- | --------- | --------- | ------------ |
| Listener | Listener left on a long-lived `EventTarget`                           | 100       | 100       | Leaked       |
| Listener | Listener removed via `AbortSignal` on close                           | 0         | 0         | Freed        |
| Timer    | `setInterval` callback never cleared                                  | 100       | 100       | Leaked       |
| Timer    | `setInterval` cleared with `clearInterval`                            | 0         | 0         | Freed        |
| Cache    | Objects stored in a `Map` with no eviction                            | 100       | 100       | Leaked       |
| Cache    | Objects stored in a `Map` capped at the newest 10                     | 10        | 10        | Capped at 10 |
| Cache    | Metadata stored in a `WeakMap` keyed by the object itself             | 0         | 0         | Freed        |
| Promise  | Unsettled `new Promise(() => {})` with no external reference          | 0         | 0         | Freed        |
| Promise  | `.then(...)` attached to one long-lived shutdown promise              | 100       | 100       | Leaked       |
| Promise  | `Promise.race([work, shutdown])` against that same shutdown promise   | 100       | 100       | Leaked       |
| Closure  | Kept callback shares a scope with a sibling closure referencing `view` | 100       | 100       | Leaked       |
| Closure  | Kept callback created in its own function with no shared scope        | 0         | 0         | Freed        |

A separate Chromium script (`browser-detached-dom.mjs`) appends 100 `<section>` panels (each containing 100 `<p>row</p>` elements), removes them from the page, and forces GC via DevTools (`HeapProfiler.collectGarbage`):

- Keeping a JS reference to **one `<p>` row** from each removed panel left **20,105** DOM nodes in memory (100 detached subtrees × 201 nodes each, plus 5 document nodes), because a child node points back to its parent and keeps the whole removed subtree alive.
- Keeping **no references** left **5** DOM nodes.

### Three results worth a second look

**A promise that never settles is not a leak by itself.** If nothing outside points to it, the promise and its `.then` callbacks are collected. It leaks only when the long-lived object is the promise itself.

**`Promise.race` against a shutdown promise adds up.** Each race attaches a reaction to both promises, and the specification stores those reactions on each promise until it settles. [3] A shutdown promise that only settles at exit holds onto a reaction from every race run before it.

**Sibling closures can share one captured environment.** In both V8 and JavaScriptCore, keeping a tiny callback that only reads `label` still retained `view` because another function in the same scope referenced `view`:

```js
// Leaks `view`: both closures share one scope
const view = makeScreen();
const label = `screen ${index}`;
const unused = () => view.rows.length;
handlers.push(() => label);

// Freed: factory function creates a separate scope without `view`
const labelOnly = (text) => () => text;
handlers.push(labelOnly(`screen ${index}`));
```

Chrome's heap snapshots have a dedicated filter for retained closure scopes. [4] Because the ECMAScript specification does not mandate how engines share closure environments, treat this as engine behaviour that can change.

## Wasted work is a different fix

The sixth example starts five requests and leaves after 40 ms:

```text
leave without aborting: 5 finished, 0 stopped early
abort on leaving:       0 finished, 5 stopped early
```

Aborting closed the connection, and the server stopped because it was listening for that. A server that ignores the disconnect would finish the work anyway.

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

These rows describe where to look. The table above them is what I tested. The back/forward cache is not a leak, but open connections can stop a page from using it. [6]

## A cleanup checklist, by owner

**The screen or component owns** listeners, observers, timers, animation frames, and requests only it needs. Create one `AbortController` when it opens. Pass its signal to `fetch` and `addEventListener`. Clear timers and disconnect observers in the same place, since they do not accept a signal.

**The session owns** sockets, subscriptions and workers. Close the old one before opening its replacement. Close message ports you have finished with.

**The app owns** caches, logs and singletons. Give each a limit when you create it. Use a `WeakMap` only when the key is an object someone else owns: it does not help with string keys.

**The server request owns** response bodies, streams, file handles and database connections. Read or cancel every response body. Undici's documentation warns that Node collects less eagerly than a browser, so relying on collection to free a connection can hurt. [7]

**For every one of these, ask:** what is the longest-lived thing that points to it, and which line removes that reference?

## Where Effect helps, and where it cannot

`Effect.acquireRelease` puts the cleanup next to the thing it cleans up, and runs it on success, failure or interruption. In the seventh example, interrupting the fiber left 0 of 100 screens in Node and between 1 and 3 of 100 in Bun, depending on the run, with every listener removed.

The same interruption did nothing for a listener added by hand inside `Effect.sync`: all 100 screens stayed. Interruption runs the finalizers you registered. It cannot know about the ones you did not.

`AbortSignal` has the same limit. It tells code to stop, and the code has to be listening.

One case the platform handles: a signal made with `AbortSignal.any` is held weakly by its sources. While someone is listening to it, though, the DOM standard says it must not be collected. [8] A listener on a combined signal can therefore live as long as the longest-lived signal in it.

## How the three engines collect

All three start from roots and trace. All three are generational: they expect most objects to die young, so they check new objects often and old ones rarely.

|                                 | V8                                                        | SpiderMonkey                                  | JavaScriptCore                                                   |
| ------------------------------- | --------------------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------- |
| Used by                         | Chrome, Edge, Node                                        | Firefox                                       | Safari, Bun                                                      |
| Young objects                   | Copies survivors out of a half-empty space [1]            | Separate nursery, then a tenured heap [9]     | Marks them in place, no copying [10]                             |
| Pauses                          | Parallel and concurrent, with incremental as fallback [1] | Incremental slices, partly concurrent [9]     | Mostly concurrent marking [10][11]                               |
| Closing gaps in memory          | Compacts when it helps [1]                                | Compacts rarely, or under memory pressure [9] | Does not compact [10]                                            |
| Finding references on the stack | Not covered here                                          | Precise [9]                                   | Conservative: anything that looks like a pointer counts [10][11] |

That last row is why a few objects can survive in Bun for no visible reason. It is my best explanation for those stragglers, not something I traced.

**What this means for app code: almost nothing.** Every leak above leaked in both engines I ran. Fix references, not collectors.

`WeakRef` and `FinalizationRegistry` do not replace cleanup. V8's own guide says to avoid code that depends on the collector acting at a predictable time. [12] The programs here use `WeakRef` to observe memory, which is a fair use. Closing a socket from a finalizer is not.

## How to measure it

1. Do the action once, to warm up caches.
2. Take a heap snapshot.
3. Do the action ten times, and undo it each time.
4. Take a second snapshot and compare. Ten extra of something is the clue.
5. Open its **Retainers** and read upwards until you reach something long-lived. [4]

A rising memory graph is not proof: that may be late cleanup. `performance.measureUserAgentSpecificMemory()` returns an estimate, and only on cross-origin isolated pages. [13]

## Limitations

- SpiderMonkey was not run. Its column is from documentation, which can lag the code.
- The V8 article is from 2019 and the WebKit articles are from 2017 and 2022. The broad design is stable, but the details may have moved.
- Forced collection shows what _can_ be collected. It says nothing about when that would happen in real use.
- Not tested: workers and message ports, WebSockets, observers, streams, file handles, native addons, animation frames. For these the checklist follows the same reasoning, not a measurement.
- No production app was profiled.

## If this is published

Link it from Day 2, at the "Memory leak type beat" line, with one sentence: "Strictly, this is wasted work." Link back from here to Day 2 for cancellation. Neither edit has been made.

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
