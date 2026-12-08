# Day 3 examples

Each numbered folder is a standalone runnable snapshot. The Effect examples use
the separation between entrypoints, composition, and reusable behavior from
[effect-worker-mono](https://github.com/backpine/effect-worker-mono), without
requiring workspace packages for a single example.

- `src/index.ts` starts the program.
- `src/runtime.ts`, where present, selects and wires the simulated dependencies.
- Feature folders under `src/` own the concurrency operations and related types.
- `simulation/` holds fake services, scenario data, timing, and console output.
- `package.json` and `tsconfig.json` stay at the snapshot root.

The TypeScript comparison snapshots retain their original layout. Every snapshot
includes its own dependencies and start command. The playground renders the
actual relative paths with `@pierre/trees`, including collapsible folders.
