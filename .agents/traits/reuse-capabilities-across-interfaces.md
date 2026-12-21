---
name: reuse-capabilities-across-interfaces
subject: CLI, MCP, UI, and other alternate interfaces for the same application
  capability
requirement: Have alternate interfaces delegate to the existing application
  capability or its authoritative API rather than creating interface-specific
  persistence and business-policy paths. Keep interface-specific decoding,
  presentation, and error translation at the adapter boundary.
applicability: Do not require an HTTP hop when an in-process shared capability
  is the established seam; genuinely different capabilities may have different
  implementations.
purpose: Keep business rules and authorization consistent across human-facing
  and agent-facing interfaces.
---
Reference: backpine/effect-worker-mono at 71cd2a70d3695f479c7c5d851f45fc22b2d76fa4, apps/cli/src/services/api.ts and apps/mcp/src/tools/users.ts. Local precedent: Fitness AGENTS.md requires UI and agent operations to share existing fitness services.