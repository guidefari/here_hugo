---
name: isolate-provider-quotas-by-endpoint-group
subject: External music and media API cooldowns, daily budgets, and background
  collection jobs
requirement: Track provider cooldowns and daily budgets per independent endpoint
  group, charging per-item units on batch endpoints, so throttling on background
  enrichment never stalls core user-facing collection, and surface the paused
  group, reason, and resume time in alerts.
purpose: Contains provider quota exhaustion to the offending job and keeps
  primary collection and diagnostics trustworthy.
---
