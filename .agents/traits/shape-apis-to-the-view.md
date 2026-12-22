---
name: shape-apis-to-the-view
subject: HTTP read endpoints serving directory, summary, or archive views in web
  applications
requirement: Serve directory and summary views from compact projection endpoints
  (counts, covers, top-N) and fetch full detail slices or paginated rows on
  demand rather than shipping multi-megabyte raw collections for client-side
  filtering, grouping, or pagination.
purpose: Keeps network transfer, browser parse CPU, and mobile memory
  proportional to rendered content instead of total archive size.
---
