import { print, report, screen, survivors } from "./measure.mjs";

const everything = new Map();
report(
  "Map with no limit",
  await survivors(100, (index) => {
    const result = screen(index);
    everything.set(`query ${index}`, result);
    return result;
  }),
  100,
);

const recent = new Map();
report(
  "Map that keeps the newest 10",
  await survivors(100, (index) => {
    const result = screen(index);
    recent.set(`query ${index}`, result);
    if (recent.size > 10) {
      recent.delete(recent.keys().next().value);
    }
    return result;
  }),
  100,
);

const notes = new WeakMap();
report(
  "WeakMap keyed by the object itself",
  await survivors(100, (index) => {
    const result = screen(index);
    notes.set(result, "seen");
    return result;
  }),
  100,
);
print(`  kept on purpose: ${everything.size} and ${recent.size}`);
