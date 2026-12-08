import { describe, expect, it } from "vitest";
import { closeTab, openTab, tabLabels } from "./tab-state";

describe("openTab", () => {
  it("adds a new tab after the active one and activates it", () => {
    expect(openTab({ paths: ["a.ts", "b.ts"], active: "a.ts" }, "c.ts")).toEqual({
      paths: ["a.ts", "c.ts", "b.ts"],
      active: "c.ts",
    });
  });

  it("activates an already open tab without reordering", () => {
    expect(openTab({ paths: ["a.ts", "b.ts"], active: "b.ts" }, "a.ts")).toEqual({
      paths: ["a.ts", "b.ts"],
      active: "a.ts",
    });
  });

  it("starts the strip from nothing", () => {
    expect(openTab({ paths: [], active: null }, "a.ts")).toEqual({ paths: ["a.ts"], active: "a.ts" });
  });
});

describe("closeTab", () => {
  it("moves to the right neighbour when the active tab closes", () => {
    expect(closeTab({ paths: ["a.ts", "b.ts", "c.ts"], active: "b.ts" }, "b.ts")).toEqual({
      paths: ["a.ts", "c.ts"],
      active: "c.ts",
    });
  });

  it("moves to the left neighbour when the last tab closes", () => {
    expect(closeTab({ paths: ["a.ts", "b.ts"], active: "b.ts" }, "b.ts")).toEqual({
      paths: ["a.ts"],
      active: "a.ts",
    });
  });

  it("keeps the active tab when another one closes", () => {
    expect(closeTab({ paths: ["a.ts", "b.ts"], active: "a.ts" }, "b.ts")).toEqual({
      paths: ["a.ts"],
      active: "a.ts",
    });
  });

  it("never closes the only tab", () => {
    const state = { paths: ["a.ts"], active: "a.ts" };
    expect(closeTab(state, "a.ts")).toBe(state);
  });
});

describe("tabLabels", () => {
  it("names unique files by their basename", () => {
    expect(tabLabels(["src/main.ts"]).get("src/main.ts")).toEqual({ name: "main.ts", hint: null });
  });

  it("adds the nearest distinguishing folder to twins", () => {
    const labels = tabLabels(["src/index.ts", "simulation/index.ts", "index.ts"]);
    expect(labels.get("src/index.ts")).toEqual({ name: "index.ts", hint: "src" });
    expect(labels.get("simulation/index.ts")).toEqual({ name: "index.ts", hint: "simulation" });
    expect(labels.get("index.ts")).toEqual({ name: "index.ts", hint: "root" });
  });

  it("walks up until twins differ", () => {
    const labels = tabLabels(["a/lib/x.ts", "b/lib/x.ts"]);
    expect(labels.get("a/lib/x.ts")).toEqual({ name: "x.ts", hint: "a/lib" });
  });
});
