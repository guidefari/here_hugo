---
name: shared-effect-transport-contracts
subject: Client and server definitions of an Effect-owned HTTP or RPC interface
requirement: Define the transport contract once and derive applicable client and
  handler types from that shared contract instead of independently duplicating
  request, success, and failure definitions.
applicability: Applies where Effect HttpApi or RPC is already established or
  deliberately selected. Do not migrate unrelated established transports merely
  to adopt Effect.
purpose: Keep client and server behavior aligned as an interface evolves.
---
Reference: https://github.com/backpine/effect-worker-mono/tree/71cd2a70d3695f479c7c5d851f45fc22b2d76fa4/packages/contracts. CLI and MCP clients consume WorkerApi, which API handlers implement.