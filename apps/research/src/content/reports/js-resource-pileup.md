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

## What I measured

Each test in `apps/research/examples/resource-pileup` creates 100 objects inside a loop, tracks them with `WeakRef` (which observes an object without keeping it alive), forces garbage collection, and counts how many are still in memory:

```js
const refs = [];
for (let i = 0; i < 100; i++) {
  const view = { i, rows: new Array(10_000) };
  refs.push(new WeakRef(view));
  app.addEventListener("resize", () => view.rows.length); // leak case
}
gc(); // `node --expose-gc` or `Bun.gc(true)`
const alive = refs.filter((ref) => ref.deref() !== undefined).length;
// 100 = all leaked, 0 = all freed
```

Pick a scenario below to compare the leaking code, the fix, and the measured survivors in Node (V8), Bun (JavaScriptCore), and Chromium:

<figure class="d-lab" aria-label="Measured leak scenarios">
<fieldset>
<legend>Scenario</legend>
<div class="d-lab-tabs">
<label for="leak-listeners"><input id="leak-listeners" type="radio" name="leak-scenario" checked>Listeners</label>
<label for="leak-timers"><input id="leak-timers" type="radio" name="leak-scenario">Timers</label>
<label for="leak-caches"><input id="leak-caches" type="radio" name="leak-scenario">Caches</label>
<label for="leak-promises"><input id="leak-promises" type="radio" name="leak-scenario">Promises</label>
<label for="leak-closures"><input id="leak-closures" type="radio" name="leak-scenario">Closures</label>
<label for="leak-dom"><input id="leak-dom" type="radio" name="leak-scenario">Detached DOM</label>
</div>
</fieldset>

<div class="d-lab-panel is-listeners">
<p class="d-lab-summary">A long-lived <code>EventTarget</code> (like <code>window</code>) keeps every listener attached to it—and anything those listeners close over—until removed.</p>
<div class="d-lab-cases">
<div class="d-lab-case is-leak">
<div class="d-lab-case-head"><span class="d-lab-case-title">Listener left behind</span><span class="d-lab-case-result">Node 100 · Bun 100 · Leaked</span></div>

```js
const view = makeView(i);
app.addEventListener("resize", () => view.rows.length);
```

</div>
<div class="d-lab-case">
<div class="d-lab-case-head"><span class="d-lab-case-title">Removed through AbortSignal</span><span class="d-lab-case-result">Node 0 · Bun 0 · Freed</span></div>

```js
const view = makeView(i);
const closed = new AbortController();
app.addEventListener("resize", () => view.rows.length, { signal: closed.signal });
closed.abort();
```

</div>
</div>
</div>

<div class="d-lab-panel is-timers">
<p class="d-lab-summary">An active interval is rooted by the runtime's timer queue. Until cleared, its callback keeps every captured value alive.</p>
<div class="d-lab-cases">
<div class="d-lab-case is-leak">
<div class="d-lab-case-head"><span class="d-lab-case-title">setInterval never cleared</span><span class="d-lab-case-result">Node 100 · Bun 100 · Leaked</span></div>

```js
const view = makeView(i);
setInterval(() => view.rows.length, 60_000);
```

</div>
<div class="d-lab-case">
<div class="d-lab-case-head"><span class="d-lab-case-title">Cleared on close</span><span class="d-lab-case-result">Node 0 · Bun 0 · Freed</span></div>

```js
const view = makeView(i);
const id = setInterval(() => view.rows.length, 60_000);
clearInterval(id);
```

</div>
</div>
</div>

<div class="d-lab-panel is-caches">
<p class="d-lab-summary">A module-level <code>Map</code> lives as long as the app. Bound its size, or use a <code>WeakMap</code> when keying by an object owned elsewhere.</p>
<div class="d-lab-cases">
<div class="d-lab-case is-leak">
<div class="d-lab-case-head"><span class="d-lab-case-title">Unbounded Map</span><span class="d-lab-case-result">Node 100 · Bun 100 · Leaked</span></div>

```js
const result = makeView(i);
cache.set(`query ${i}`, result);
```

</div>
<div class="d-lab-case">
<div class="d-lab-case-head"><span class="d-lab-case-title">Map capped at 10 entries</span><span class="d-lab-case-result">Node 10 · Bun 10 · Capped</span></div>

```js
const result = makeView(i);
recent.set(`query ${i}`, result);
if (recent.size > 10) recent.delete(recent.keys().next().value);
```

</div>
<div class="d-lab-case">
<div class="d-lab-case-head"><span class="d-lab-case-title">WeakMap keyed by the object</span><span class="d-lab-case-result">Node 0 · Bun 0 · Freed</span></div>

```js
const result = makeView(i);
metadata.set(result, "seen");
```

</div>
</div>
</div>

<div class="d-lab-panel is-promises">
<p class="d-lab-summary">An unreachable unsettled promise is collected. The leak happens when you attach reactions to a single long-lived promise (like a shutdown signal).</p>
<div class="d-lab-cases">
<div class="d-lab-case">
<div class="d-lab-case-head"><span class="d-lab-case-title">Unsettled promise, nobody holds it</span><span class="d-lab-case-result">Node 0 · Bun 0 · Freed</span></div>

```js
const view = makeView(i);
void new Promise(() => {}).then(() => view.rows.length);
```

</div>
<div class="d-lab-case is-leak">
<div class="d-lab-case-head"><span class="d-lab-case-title">.then on a long-lived shutdown promise</span><span class="d-lab-case-result">Node 100 · Bun 100 · Leaked</span></div>

```js
const view = makeView(i);
void shutdown.then(() => view.rows.length);
```

</div>
<div class="d-lab-case is-leak">
<div class="d-lab-case-head"><span class="d-lab-case-title">Promise.race against that shutdown promise</span><span class="d-lab-case-result">Node 100 · Bun 100 · Leaked</span></div>

```js
const result = makeView(i);
void Promise.race([Promise.resolve(result), shutdown]);
```

</div>
</div>
</div>

<div class="d-lab-panel is-closures">
<p class="d-lab-summary">Closures defined in the same lexical scope can share one captured environment in both V8 and JavaScriptCore.</p>
<div class="d-lab-cases">
<div class="d-lab-case is-leak">
<div class="d-lab-case-head"><span class="d-lab-case-title">Shared scope with sibling closure</span><span class="d-lab-case-result">Node 100 · Bun 100 · Leaked</span></div>

```js
const view = makeView(i);
const label = `screen ${i}`;
const unused = () => view.rows.length;
handlers.push(() => label); // retains `view` via shared scope
```

</div>
<div class="d-lab-case">
<div class="d-lab-case-head"><span class="d-lab-case-title">Callback built in its own function</span><span class="d-lab-case-result">Node 0 · Bun 0 · Freed</span></div>

```js
const labelOnly = (text) => () => text;
const view = makeView(i);
handlers.push(labelOnly(`screen ${i}`));
```

</div>
</div>
</div>

<div class="d-lab-panel is-dom">
<p class="d-lab-summary">In Chromium (<code>browser-detached-dom.mjs</code>), 100 <code>&lt;section&gt;</code> panels with 100 <code>&lt;p&gt;row&lt;/p&gt;</code> children each are appended, removed, and garbage-collected via DevTools. Keeping one child keeps the whole detached subtree alive because every child points to its parent.</p>
<div class="d-lab-cases">
<div class="d-lab-case is-leak">
<div class="d-lab-case-head"><span class="d-lab-case-title">One row kept from each removed panel</span><span class="d-lab-case-result">Chromium: 20,105 DOM nodes</span></div>

```js
panel.remove();
window.closedPanels.push(panel.firstChild); // pins all 201 nodes per panel
```

</div>
<div class="d-lab-case">
<div class="d-lab-case-head"><span class="d-lab-case-title">No references kept after removal</span><span class="d-lab-case-result">Chromium: 5 DOM nodes</span></div>

```js
panel.remove();
```

</div>
</div>
</div>
</figure>

### Three results worth a second look

**A promise that never settles is not a leak by itself.** If nothing outside points to it, the promise and its `.then` callbacks are collected. It leaks only when the long-lived object is the promise itself.

**`Promise.race` against a shutdown promise adds up.** Each race attaches a reaction to both promises, and the specification stores those reactions on each promise until it settles. [3] A shutdown promise that only settles at exit holds onto a reaction from every race run before it.

**Sibling closures can share one captured environment.** In the **Closures** tab above, keeping a tiny callback that only reads `label` still retained `view` in both V8 and JavaScriptCore because `unused` captured `view` in the same scope. Chrome's heap snapshots have a dedicated filter for retained closure scopes. [4] Because the ECMAScript specification does not mandate how engines share closure environments, treat this as engine behaviour that can change.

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
