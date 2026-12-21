---
name: allowlisted-telemetry-export
subject: Application-owned telemetry crossing an export boundary
requirement: Export only reviewed event or span names, attributes, and safe
  error classifications. Sanitize automatic exception events and nested causes
  as well as handwritten records. Exclude sensitive content such as source,
  prompts, health or financial data, identities, raw URLs, SQL parameters, and
  arbitrary exception text unless a specific field has an explicitly reviewed
  safe contract.
applicability: Use the established sanitization seam; do not invent an
  additional exporter or claim application sanitizers cover a separately owned
  platform export.
purpose: Make exported diagnostics useful without silently disclosing private
  application data.
---
Examples: Finances packages/telemetry/src/privacy.ts, OpenCode Review src/telemetry/privacy.ts, and GBFM docs/observability.md distinguish application privacy from native Cloudflare exports.