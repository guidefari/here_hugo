# Walkthrough runtime

The player already runs inside Effect UI. Demo programs return Effects and
run in that runtime, not a separate `ManagedRuntime` per Play click.

`livePool` owns one child scope for each run. Leaving the step, replaying, or
disposing the player aborts the simulated I/O, interrupts that scope and waits
for cleanup. Event listeners and timers belong to the same lifetime.

The TypeScript implementation crosses into Effect at the stream adapter.
That adapter aborts its controller and waits for the native promise to settle
when interrupted. The Effect implementation stays an Effect throughout.

The Effect program calls `Effect.forEach` directly. There is no custom
concurrency-options API. The selected limit supplies the native option in both
the running program and the visible/copied code. The typed demo input rejects
invalid limits; input validation does not belong in the lesson's import loop.

`runImport` owns the running import fiber and the cancellation-listener fiber.
User cancellation runs `Fiber.interrupt(importFiber)`; normal completion or
failure ends the parent and disposes the listener. This runtime wiring is not
part of the lesson's product-import program.

User cancellation is separate from leaving the step. It interrupts running
imports, waits for their cleanup and emits the cancelled outcome. Leaving the
step also cleans up, but does not send events to a disposed player.

This follows Ratstack's [runtime boundary guidance](https://ratstack.sh/lore/run-effect-at-the-boundary):
use the framework's existing runtime and let the integration own its lifetime.
