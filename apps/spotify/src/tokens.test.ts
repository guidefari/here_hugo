import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const root = new URL(".", import.meta.url).pathname;
const sheets = readdirSync(root, { recursive: true, encoding: "utf8" }).flatMap((path) =>
  path.endsWith(".css") && path !== "tokens.css"
    ? [{ path, text: readFileSync(join(root, path), "utf8") }]
    : [],
);

it("keeps every border radius on a token", () => {
  const raw = sheets.flatMap(({ path, text }) =>
    [...text.matchAll(/border(?:-[a-z]+)*-radius:\s*([^;]+);/g)].flatMap((match) => {
      const value = match[1] ?? "";
      return /\d/.test(value.replaceAll(/var\([^)]*\)|\b0\b/g, "")) ? [`${path}: ${value}`] : [];
    }),
  );
  expect(raw).toEqual([]);
});

it("keeps colours on tokens", () => {
  const raw = sheets.flatMap(({ path, text }) =>
    [...text.replaceAll(/mask-image:[^;]+;/g, "").matchAll(/#[0-9a-f]{3,8}\b|rgba?\(/gi)].map(
      (match) => `${path}: ${match[0]}`,
    ),
  );
  expect(raw).toEqual([]);
});
