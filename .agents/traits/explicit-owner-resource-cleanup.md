---
name: explicit-owner-resource-cleanup
subject: Long-lived resources, handles, connections, caches, and response bodies
  across TypeScript and Effect applications
requirement: Assign every retained resource to one explicit lifetime owner
  (screen/component, session, app, or server request) and pair acquisition with
  explicit release in that owner's scope rather than relying on garbage
  collection. In Effect, prefer Scope/Layer acquisition
  (`Effect.acquireRelease`, `Effect.acquireUseRelease`, `Effect.forkScoped`) and
  bounded `Cache.makeWith`; at native JS/Web boundaries, tie view
  listeners/observers/timers/fetches to a shared `AbortController` and teardown,
  close any existing socket/worker/port before opening its replacement, bound
  every app-lived cache or log at creation (using `WeakMap` only for
  externally-owned object keys), and consume or cancel every HTTP response body
  before a request finishes.
applicability: Complements `effect-scoped-resource-ownership`,
  `effect-native-owned-caches`, and `bounded-effect-stream-processing` by
  enforcing close-before-replace on reconnects, explicit bounds on non-Effect
  caches/logs, response-body consumption/cancellation, and explicit teardown at
  native DOM/Web boundaries.
purpose: Prevent memory leaks, detached DOM retention, orphaned connections, and
  stalled HTTP connection pools by making the line that breaks each long-lived
  reference explicit.
---
Source: `apps/research/src/content/reports/js-resource-pileup.md` ("A cleanup checklist, by owner").

For every resource, answer two questions before shipping:
1. What is the longest-lived thing pointing to it?
2. Which line breaks that reference when the owner ends or reconnects?

Key rules by owner:
- **Screen / component**: bind listeners, observers, timers, animation frames, and view-local fetches to the view's `Scope` (`Effect.acquireRelease` + `Effect.forkScoped`) or a single `AbortController` + paired teardown.
- **Session**: close the previous WebSocket, subscription, worker, or `MessagePort` before creating its replacement.
- **App**: bound caches, logs, and singletons at creation time (`Cache.makeWith` with `capacity` and failure-safe `timeToLive` in Effect; `WeakMap` only for externally-owned object keys).
- **Server request**: consume or cancel every HTTP response body (`Effect.acquireUseRelease` or `try...finally` with `res.body?.cancel()`), and release streams, file handles, and DB connections before returning.
