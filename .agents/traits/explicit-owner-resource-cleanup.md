---
name: explicit-owner-resource-cleanup
subject: Retained resources, connections, caches, and response bodies outside
  plain Effect-managed scopes
requirement: Bind every retained resource to one explicit lifetime owner
  (screen, session, app, or request) and release it explicitly instead of
  relying on garbage collection. Pair native listeners, observers, timers, and
  fetches with a shared `AbortController` or teardown; close any existing
  socket, worker, or `MessagePort` before opening its replacement; bound every
  app-lived cache or log at creation (`WeakMap` only for externally-owned object
  keys); and consume or cancel every HTTP response body before a request ends.
applicability: Complements `effect-scoped-resource-ownership`,
  `effect-native-owned-caches`, and `bounded-effect-stream-processing`. Inside
  Effect code, prefer `Effect.acquireRelease`, `Effect.acquireUseRelease`,
  `Effect.forkScoped`, and bounded `Cache.makeWith` to satisfy these same
  boundaries.
purpose: Prevent memory leaks, detached DOM retention, orphaned reconnects, and
  stalled HTTP connection pools by making the line that breaks every long-lived
  reference explicit.
---
Source: `apps/research/src/content/reports/js-resource-pileup.md` ("A cleanup checklist, by owner").

Before shipping any retained resource, identify (1) the longest-lived object pointing to it and (2) the exact line that removes that reference on teardown or reconnect.
