import { describe, expect, it } from "vitest";
import { byPathOrder, modifiedStatus } from "./file-tree-view";

const entry = (path: string) => ({
  path,
  basename: path,
  depth: 0,
  isDirectory: false,
  segments: [path],
});

describe("byPathOrder", () => {
  it("keeps the playground's file order: entry first, package.json last", () => {
    const paths = ["main.ts", "contracts.ts", "simulate.ts", "package.json"];
    const sorted = ["package.json", "simulate.ts", "main.ts", "contracts.ts"]
      .map(entry)
      .sort(byPathOrder(paths))
      .map(({ path }) => path);
    expect(sorted).toEqual(paths);
  });

  it("orders folders by their first descendant, keeping the source tree first", () => {
    const paths = [
      "src/index.ts",
      "simulation/scenario.ts",
      "src/products/import-products.ts",
      "package.json",
    ];
    const sorted = [
      entry("package.json"),
      { ...entry("simulation"), isDirectory: true },
      { ...entry("src"), isDirectory: true },
    ]
      .sort(byPathOrder(paths))
      .map(({ path }) => path);
    expect(sorted).toEqual(["src", "simulation", "package.json"]);
  });
});

describe("modifiedStatus", () => {
  it("marks each edited file as modified", () => {
    expect(modifiedStatus(["main.ts"])).toEqual([{ path: "main.ts", status: "modified" }]);
  });
});
