import { expect, it } from "@effect/vitest";
import { attachHovers, compile } from "./compile";
import { day01Frames, day01HoverSymbols } from "./day-01";

const hoversIn = (frame: {
  readonly lines: ReadonlyArray<{
    readonly tokens: ReadonlyArray<{ readonly text: string; readonly hover?: string | undefined }>;
  }>;
}) => frame.lines.flatMap((line) => line.tokens.flatMap((token) => (token.hover ? [token] : [])));

it("attaches compiler hovers from the installed TypeScript to the exact identifiers", async () => {
  const walkthrough = await compile("Fetch and retry", day01Frames, day01HoverSymbols);
  const types = (index: number) =>
    hoversIn(walkthrough.frames[index] ?? { lines: [] }).map((token) => token.hover);

  expect(types(0)).toContain("retryable: (cause: unknown) => boolean");
  expect(types(1)).toContain("getWithRetry: (url: string) => Promise<Response>");
  expect(types(5)).toContain("get: (url: string) => Effect<Response, NetworkError, never>");
  expect(types(5)).toContain("tryPromise(…): Effect<Response, NetworkError, never>");
  expect(types(5)).toContain("fail(…): Effect<never, HttpError, never>");
  expect(types(8)).toContain("retryPolicy: Schedule<Duration, unknown, never, never>");
  expect(types(9)).toContain("request: Effect<Response, NetworkError, never>");
  expect(types(9)).toContain(
    "retry(…): <A, R>(self: Effect<A, NetworkError, R>) => Effect<A, NetworkError, R>",
  );
  for (const frame of walkthrough.frames) {
    for (const token of hoversIn(frame)) {
      expect(token.hover?.startsWith(`${token.text}`)).toBe(true);
      expect(day01HoverSymbols).toContain(token.text);
    }
  }
}, 60_000);

it("fails the build instead of hiding compiler errors in a snippet", async () => {
  const frame = day01Frames[0];
  if (!frame) {
    throw new Error("Missing first lesson frame");
  }
  await expect(
    compile(
      "Broken types",
      [{ ...frame, lines: [{ id: "bad", text: 'const total: number = "three"' }], focus: [] }],
      ["total"],
    ),
  ).rejects.toThrow("do not type-check");
}, 60_000);

it("splits highlighted tokens at hover boundaries without changing the text", () => {
  const tokens = attachHovers(
    [
      { text: "  const ", color: "a" },
      { text: "get", color: "b" },
      { text: " = x", color: "c" },
    ],
    [{ line: 0, start: 8, end: 11, type: "get: string" }],
  );
  expect(tokens.map((token) => token.text).join("")).toBe("  const get = x");
  expect(tokens.filter((token) => token.hover)).toEqual([
    { text: "get", color: "b", hover: "get: string" },
  ]);
});

it("compiles authored frames to highlighted tokens without changing the source", async () => {
  const walkthrough = await compile("Fetch and retry", day01Frames);
  expect(walkthrough.frames).toHaveLength(11);
  for (const [index, frame] of walkthrough.frames.entries()) {
    expect(frame.code).toBe(day01Frames[index]?.lines.map((line) => line.text).join("\n"));
    expect(
      frame.lines.map((line) => line.tokens.map((token) => token.text).join("")).join("\n"),
    ).toBe(frame.code);
  }
  expect(walkthrough.frames[9]?.code).toContain(
    "Effect.retry({ schedule: retryPolicy, while: retryable })",
  );
  expect(walkthrough.frames[10]?.code).toContain("Effect.retry({ times: 1, while: retryable })");
});

it("rejects broken annotation targets and unstable line identities", async () => {
  const frame = day01Frames[0];
  if (!frame) {
    throw new Error("Missing first lesson frame");
  }
  await expect(compile("Broken focus", [{ ...frame, focus: ["missing"] }])).rejects.toThrow(
    "Missing focus target",
  );
  await expect(
    compile("Duplicate", [
      {
        ...frame,
        lines: [
          { id: "same", text: "a" },
          { id: "same", text: "a" },
        ],
      },
    ]),
  ).rejects.toThrow("Duplicate line");
  await expect(
    compile("Unstable", [
      { ...frame, lines: [{ id: "same", text: "a" }], focus: [] },
      { ...frame, lines: [{ id: "same", text: "b" }], focus: [] },
    ]),
  ).rejects.toThrow("changes text");
  await expect(compile("Empty", [])).rejects.toThrow();
});
