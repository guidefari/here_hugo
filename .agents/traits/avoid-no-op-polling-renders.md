---
name: avoid-no-op-polling-renders
subject: Periodic polling state updates and derived list computations in
  interactive UI views
requirement: Skip state updates when a polled snapshot is unchanged, and memoize
  derived filtering and sorting over large lists so periodic ticks do not
  trigger unnecessary full-view re-renders.
purpose: Eliminates idle main-thread work and keeps long lists and cover walls
  responsive during background polling.
---
