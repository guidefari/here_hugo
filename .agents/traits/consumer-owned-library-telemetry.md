---
name: consumer-owned-library-telemetry
subject: Observability in reusable libraries and SDKs
requirement: Keep telemetry opt-in and let the consuming host own provider, SDK,
  exporter, configuration, and lifecycle. Integrate through an intentional
  instrumentation or tracer/context seam rather than starting a global telemetry
  runtime inside ordinary library operations.
purpose: Allow libraries to participate in a consumer's traces without hijacking
  its runtime or exporting data unexpectedly.
---
Example: EPUB docs/engine-observability.md describes a consumer-owned tracer/context adapter and host-owned providers and exporters.