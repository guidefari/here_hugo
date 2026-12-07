import { describe, expect, it } from "vitest";
import { applyEdits, changedFiles, clearEdits, editsKey, readEdits, writeEdits } from "./edits";
import type { EditStore } from "./edits";

const original = {
  "main.ts": "console.log(1);\n",
  "package.json": '{ "name": "x" }',
};

function memoryStore(): EditStore & { readonly entries: Map<string, string> } {
  const entries = new Map<string, string>();
  return {
    entries,
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => void entries.set(key, value),
    removeItem: (key) => void entries.delete(key),
  };
}

const throwingStore: EditStore = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
  removeItem: () => {
    throw new Error("blocked");
  },
};

describe("edits", () => {
  it("stores only files that differ from the snapshot", () => {
    const store = memoryStore();
    writeEdits(store, "day-03/04-worker-pool", original, {
      ...original,
      "main.ts": "console.log(2);\n",
    });

    expect(JSON.parse(store.entries.get(editsKey("day-03/04-worker-pool")) ?? "{}")).toEqual({
      "main.ts": "console.log(2);\n",
    });
    expect(readEdits(store, "day-03/04-worker-pool")).toEqual({ "main.ts": "console.log(2);\n" });
  });

  it("removes the entry once edits match the original again", () => {
    const store = memoryStore();
    writeEdits(store, "a/b", original, { ...original, "main.ts": "changed" });
    writeEdits(store, "a/b", original, original);
    expect(store.entries.size).toBe(0);
  });

  it("keys edits per snapshot", () => {
    const store = memoryStore();
    writeEdits(store, "a/b", original, { ...original, "main.ts": "changed" });
    expect(readEdits(store, "a/c")).toEqual({});
  });

  it("clears edits on reset", () => {
    const store = memoryStore();
    writeEdits(store, "a/b", original, { ...original, "main.ts": "changed" });
    clearEdits(store, "a/b");
    expect(readEdits(store, "a/b")).toEqual({});
  });

  it("survives unavailable or corrupt storage", () => {
    expect(readEdits(undefined, "a/b")).toEqual({});
    expect(readEdits(throwingStore, "a/b")).toEqual({});
    expect(() => writeEdits(throwingStore, "a/b", original, { "main.ts": "x" })).not.toThrow();
    expect(() => clearEdits(throwingStore, "a/b")).not.toThrow();

    const store = memoryStore();
    store.setItem(editsKey("a/b"), "{not json");
    expect(readEdits(store, "a/b")).toEqual({});
    store.setItem(editsKey("a/b"), JSON.stringify({ "main.ts": 1, "package.json": "{}" }));
    expect(readEdits(store, "a/b")).toEqual({ "package.json": "{}" });
  });

  it("applies edits only to files in the snapshot", () => {
    expect(applyEdits(original, { "main.ts": "edited", "extra.ts": "ignored" })).toEqual({
      "main.ts": "edited",
      "package.json": original["package.json"],
    });
    expect(changedFiles(original, { ...original, "extra.ts": "x" })).toEqual({});
  });
});
