---
name: effect-native-owned-caches
subject: Keyed lookup caches and concurrent lookup deduplication in Effect applications
requirement: Prefer Effect Cache over custom Map, TTL, eviction, and in-flight
  bookkeeping when its semantics fit. Construct and share the cache in its
  owning layer, bound capacity, and select freshness and failure TTLs
  deliberately; transient failures and degraded fallback results should not be
  cached by default.
applicability: Do not introduce caching without a current need. A custom cache
  is acceptable when required semantics cannot be expressed by the installed
  Effect cache APIs.
purpose: Reuse managed caching and deduplication without stale degraded results
  or ineffective per-call caches.
---
Source: ~/dotfiles/agents/.agents/skills/coding-standards/references/effect/references/CACHING.md.