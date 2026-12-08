import { Option } from "effect";
import { describe, expect, it } from "vitest";
import { routePosition, WorkspaceRoute } from "./workspace-route";

describe("workspace URL state", () => {
  it("parses a shareable file location and project search", () => {
    const route = Option.getOrThrow(
      WorkspaceRoute.parse(
        "/play/?snapshot=day-03%2F10-effect-foreach&from=4&file=src%2Fproducts%2Fimport-products.ts&line=4&column=58&q=importProduct&regex=1&matchCase=1",
      ),
    );
    expect(routePosition(route, "src/index.ts")).toEqual({
      path: "src/products/import-products.ts",
      line: 4,
      column: 58,
    });
    expect(route.search).toMatchObject({
      snapshot: "day-03/10-effect-foreach",
      from: "4",
      q: "importProduct",
      regex: "1",
      matchCase: "1",
    });
    expect(Option.getOrThrow(WorkspaceRoute.parse(WorkspaceRoute.print(route)))).toEqual(route);
  });

  it("defaults missing, invalid or excessive positions without accepting traversal", () => {
    for (const query of ["", "?file=..%2Fsecret&line=-1&column=nope", "?line=1000001&column=0"]) {
      const route = Option.getOrThrow(WorkspaceRoute.parse(`/play/${query}`));
      expect(routePosition(route, "src/index.ts")).toEqual({
        path: "src/index.ts",
        line: 1,
        column: 1,
      });
    }
  });
});
