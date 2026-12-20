---
name: limit-music-provider-reads
subject: Music catalog enrichment and browsing in the Listening Room
requirement: Serve browsing from cached metadata. Reuse existing provider
  responses, deduplicate and batch missing lookups, bound background request
  volume across providers, and respect Retry-After without immediate retries.
purpose: Protect listening collection and provider quotas as the library and
  visitor traffic grow.
---
