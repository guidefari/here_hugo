---
name: opt-in-owner-controls-on-public-apps
subject: Owner-only authenticated mutation APIs and controls hosted on
  public-facing web applications
requirement: Never auto-fetch Access-protected owner endpoints on public pages;
  gate owner UI behind an explicit local opt-in. Isolate owner mutation APIs
  under a dedicated least-privilege Access policy with origin and custom-header
  CSRF checks, and deploy relaxed OAuth scope validation before running
  re-consent.
purpose: Prevents login-redirect leaks for public visitors, enforces least
  privilege across client tokens, and keeps OAuth scope upgrades zero-downtime.
---
