import { describe, expect, it } from "vitest";
import { searchFiles } from "./project-search";

const options = { query: "importProduct", caseSensitive: false, regex: false };
const files = {
  "src/index.ts": "importProduct(1);\nIMPORTPRODUCT(2);",
  "src/products/import-product.ts":
    "export const importProduct = () => {};\nimportProduct(3); importProduct(4);",
};

describe("project search", () => {
  it("returns every occurrence across files with one-based locations", () => {
    const result = searchFiles(files, options);
    expect(result.status).toBe("ready");
    if (result.status !== "ready") {
      return;
    }
    expect(result.matches).toHaveLength(5);
    expect(result.matches[0]).toMatchObject({
      path: "src/index.ts",
      line: 1,
      column: 1,
      length: 13,
    });
    expect(result.matches.at(-1)).toMatchObject({
      path: "src/products/import-product.ts",
      line: 2,
      column: 19,
    });
  });

  it("searches current contents rather than a cached original snapshot", () => {
    expect(
      searchFiles({ "index.ts": "unsaved change" }, { ...options, query: "unsaved" }),
    ).toMatchObject({
      status: "ready",
      matches: [{ path: "index.ts", line: 1, column: 1, length: 7 }],
    });
  });

  it("supports case-sensitive and regular expression searches", () => {
    const sensitive = searchFiles(files, { ...options, caseSensitive: true });
    expect(sensitive.status === "ready" && sensitive.matches.length).toBe(4);
    expect(
      searchFiles(files, { ...options, query: String.raw`\(\d\)`, regex: true }),
    ).toMatchObject({
      status: "ready",
      matches: [
        { path: "src/index.ts", line: 1, column: 14 },
        { path: "src/index.ts", line: 2, column: 14 },
        { path: "src/products/import-product.ts", line: 2, column: 14 },
        { path: "src/products/import-product.ts", line: 2, column: 32 },
      ],
    });
  });

  it("treats punctuation literally unless regex is enabled", () => {
    expect(searchFiles({ "index.ts": "a.b a+b" }, { ...options, query: "a.b" })).toMatchObject({
      status: "ready",
      matches: [{ column: 1, length: 3 }],
    });
    expect(searchFiles(files, { ...options, query: "[", regex: true })).toEqual({
      status: "invalid",
      message: "Invalid regular expression.",
    });
  });

  it("handles empty queries, CRLF and zero-width regexes without looping", () => {
    expect(searchFiles(files, { ...options, query: "" })).toMatchObject({ matches: [] });
    expect(
      searchFiles({ "a.ts": "one\r\ntwo" }, { ...options, query: "^", regex: true }),
    ).toMatchObject({
      matches: [
        { line: 1, column: 1, length: 0 },
        { line: 2, column: 1, length: 0 },
      ],
    });
  });

  it("bounds the rendered result set and reports truncation", () => {
    expect(searchFiles(files, options, 2)).toMatchObject({
      status: "ready",
      matches: [{ line: 1 }, { line: 2 }],
      truncated: true,
    });
  });
});
