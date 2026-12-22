import { setTimeout as pause } from "node:timers/promises";

const collect = globalThis.Bun ? () => globalThis.Bun.gc(true) : globalThis.gc;

export async function survivors(count, make) {
  if (!collect) {
    throw new Error("Run Node with --expose-gc");
  }
  const refs = [];
  for (let index = 0; index < count; index++) {
    refs.push(new WeakRef(make(index)));
    await Promise.resolve();
  }
  for (let pass = 0; pass < 8; pass++) {
    await pause(5);
    collect();
  }
  return refs.filter((ref) => ref.deref() !== undefined).length;
}

export const screen = (index) => ({ index, rows: new Array(10_000).fill(index) });
export const print = (line) => process.stdout.write(`${line}\n`);
export const report = (name, alive, total) =>
  print(`  ${name.padEnd(52)} ${String(alive).padStart(3)} of ${total} still in memory`);
