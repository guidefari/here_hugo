import { expect, it } from "@effect/vitest";
import { compile } from "./compile";
import type { SourceFrame } from "./compile";

const frame: SourceFrame = {
  title: "A request",
  filename: "request.ts",
  explanation: "get returns a response.",
  implication: "",
  lines: [{ id: "get", text: "async function get(url: string) { return await fetch(url) }" }],
  focus: ["get"],
  references: [{ text: "get", line: "get", symbol: "get" }],
};

it("binds prose to the actual compiler hover without a separate symbol allowlist", async () => {
  const result = await compile("A request", [frame]);
  const compiled = result.frames[0];
  const reference = compiled.references?.[0];
  const target = compiled.lines
    .flatMap((line) => line.tokens.map((token, index) => ({ key: `${line.id}:${index}`, token })))
    .find(({ key }) => key === reference?.key);
  expect(reference?.text).toBe("get");
  expect(target?.token.text).toBe("get");
  expect(target?.token.hover).toBe("get: (url: string) => Promise<Response>");
  expect(compiled.explanation).toBe(frame.explanation);
});

it("rejects references to absent prose, absent code and absent compiler symbols", async () => {
  await expect(
    compile("Missing prose", [
      {
        ...frame,
        references: [{ text: "other", line: "get", symbol: "get" }],
      },
    ]),
  ).rejects.toThrow("Missing prose reference");
  await expect(
    compile("Missing line", [
      {
        ...frame,
        references: [{ text: "get", line: "missing", symbol: "get" }],
      },
    ]),
  ).rejects.toThrow("Missing prose reference line");
  await expect(
    compile("Missing symbol", [
      {
        ...frame,
        references: [{ text: "get", line: "get", symbol: "other" }],
      },
    ]),
  ).rejects.toThrow("Missing compiler hover");
});

it("rejects ambiguous bindings rather than showing the wrong type", async () => {
  await expect(
    compile("Ambiguous prose", [
      {
        ...frame,
        lines: [...frame.lines, { id: "other", text: "const other = 42" }],
        references: [
          { text: "get", line: "get", symbol: "get" },
          { text: "get", line: "other", symbol: "other" },
        ],
      },
    ]),
  ).rejects.toThrow("Ambiguous prose reference");
});
