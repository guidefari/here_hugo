---
name: scoped-telemetry-enablement
subject: Telemetry defaults for owner source checkouts and published consumers
requirement: Keep published-consumer export opt-in. Where a source-checkout
  workflow intentionally supplies local telemetry defaults, apply them only when
  no explicit destination is configured and preserve SDK and signal-specific
  disable flags. Do not assume a local-development default authorizes hosted
  export or the same behavior in released consumers.
applicability: Applies to reusable libraries, SDKs, and distributed developer
  tools. It does not change an explicitly selected telemetry policy for a
  first-party deployed product.
purpose: Provide convenient owner development diagnostics without surprising
  downstream users or overriding deliberate configuration.
---
Examples: SRX tools/cli-telemetry/src/Telemetry.ts distinguishes sourceCheckout from published execution; EPUB and Foldkit Native preserve explicit opt-outs.