---
name: scope-startup-fetches-to-active-route
subject: Initial boot network requests and eager module imports in multi-view
  web applications
requirement: On initial boot, fetch only data needed by the active route and
  always-visible chrome. Defer secondary-route data, background fan-out queries,
  and non-critical modules such as secondary features and telemetry until their
  route is entered or the main thread is idle.
purpose: Prevents deep links and cold loads from paying the network, backend,
  and script-parse cost of unrelated views.
---
