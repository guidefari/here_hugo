import { expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { attachHovers, compile } from "./compile";
import { day01Frames, day01HoverSymbols } from "./day-01";
import { computeHovers } from "./hover-types";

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
  for (const index of [1, 2, 3]) {
    expect(types(index)).toContain("get: (url: string) => Promise<Response>");
    expect(types(index)).not.toContain("getWithRetry: (url: string) => Promise<Response>");
  }
  for (const index of [4, 5]) {
    expect(types(index)).toContain("getWithRetry: (url: string) => Promise<Response>");
  }
  expect(types(6)).toContain("get: (url: string) => Effect<Response, NetworkError, never>");
  expect(types(6)).toContain("tryPromise(…): Effect<Response, NetworkError, never>");
  expect(types(6)).toContain("fail(…): Effect<never, HttpError, never>");
  expect(types(9)).toContain("retryPolicy: Schedule<Duration, unknown, never, never>");
  expect(types(10)).toContain("request: Effect<Response, NetworkError, never>");
  expect(types(10)).toContain(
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

it("requires authored imports even when hovers are not requested", async () => {
  const frame = day01Frames[10];
  if (!frame) {
    throw new Error("Missing composed lesson frame");
  }
  expect(frame.lines.map((line) => line.text)).toContain(
    'import { NetworkError, HttpError, retryable } from "../shared/errors"',
  );
  for (const symbol of ["NetworkError", "HttpError", "retryable"]) {
    const imports = ["NetworkError", "HttpError", "retryable"]
      .filter((name) => name !== symbol)
      .join(", ");
    const lines = frame.lines.map((line) =>
      line.id === "retry-errors-import"
        ? { ...line, text: `import { ${imports} } from "../shared/errors"` }
        : line,
    );
    await expect(compile("Missing import", [{ ...frame, lines }])).rejects.toThrow(symbol);
  }
}, 60_000);

it.effect(
  "returns typed diagnostics and can run the real compiler again after failure",
  () =>
    Effect.gen(function* () {
      const failure = yield* computeHovers([
        { code: "const failure = new NetworkError()", symbols: ["failure"] },
      ]).pipe(Effect.flip);
      expect(failure._tag).toBe("CompilerFailure");
      expect(failure.operation).toBe("validate snippets");
      expect(failure.message).toContain("Cannot find name 'NetworkError'");

      const request = computeHovers([
        {
          code: 'import { HttpError } from "../shared/errors"\nconst failure = new HttpError(503)',
          symbols: ["failure"],
        },
      ]);
      for (let attempt = 0; attempt < 2; attempt++) {
        const hovers = yield* request;
        expect(hovers[0]).toContainEqual({
          line: 1,
          start: 6,
          end: 13,
          type: "failure: HttpError",
        });
      }
    }),
  60_000,
);

it.effect(
  "keeps frame declarations isolated and permits empty text-only frames",
  () =>
    Effect.gen(function* () {
      expect(
        yield* computeHovers([
          { code: "", symbols: [] },
          { code: "const total = 1", symbols: ["total"] },
          { code: 'const total = "one"', symbols: ["total"] },
        ]),
      ).toEqual([
        [],
        [{ line: 0, start: 6, end: 11, type: "total: 1" }],
        [{ line: 0, start: 6, end: 11, type: 'total: "one"' }],
      ]);

      const failure = yield* computeHovers([
        { code: "class NetworkError extends Error {}", symbols: [] },
        { code: "const failure = new NetworkError()", symbols: [] },
      ]).pipe(Effect.flip);
      expect(failure.operation).toBe("validate snippets");
      expect(failure.message).toContain("Cannot find name 'NetworkError'");
    }),
  60_000,
);

it("rejects Effect APIs without authored package imports", async () => {
  const frame = day01Frames[6];
  if (!frame) {
    throw new Error("Missing Effect request frame");
  }
  await expect(
    compile("Missing Effect", [
      {
        ...frame,
        lines: frame.lines.filter((line) => line.id !== "effect-import"),
      },
    ]),
  ).rejects.toThrow("Cannot find name 'Effect'");
}, 60_000);

it("compiles text-only frames and preserves their authored points", async () => {
  const walkthrough = await compile(
    "Context",
    [
      {
        title: "Before the code",
        filename: "",
        explanation: "One request, two implementations.",
        implication: "Compare the same retry behavior.",
        points: ["Four attempts at most", "Only transient failures are retried"],
        lines: [],
        focus: [],
      },
    ],
    day01HoverSymbols,
  );
  expect(walkthrough.frames[0]).toMatchObject({
    filename: "",
    code: "",
    lines: [],
    focus: [],
    points: ["Four attempts at most", "Only transient failures are retried"],
  });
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
  expect(walkthrough.frames).toHaveLength(12);
  for (const [index, frame] of walkthrough.frames.entries()) {
    expect(frame.code).toBe(day01Frames[index]?.lines.map((line) => line.text).join("\n"));
    expect(
      frame.lines.map((line) => line.tokens.map((token) => token.text).join("")).join("\n"),
    ).toBe(frame.code);
  }
  const bare = walkthrough.frames[1]?.code;
  const checked = walkthrough.frames[2]?.code;
  const caught = walkthrough.frames[3]?.code;
  expect(bare).toContain("async function get(url: string): Promise<Response>");
  expect(bare).toContain("return await fetch(url)");
  expect(bare).not.toContain("response.ok");
  expect(bare).not.toContain("catch");
  expect(bare).not.toContain("import");
  expect(checked).toContain('import { HttpError } from "../shared/errors"');
  expect(checked).toContain("if (!response.ok) throw new HttpError(response.status)");
  expect(checked).toContain("return response");
  expect(checked).not.toContain("catch");
  expect(checked).not.toContain("NetworkError");
  expect(caught).toContain('import { NetworkError, HttpError } from "../shared/errors"');
  expect(caught).toContain("fetch(url).catch((cause: unknown) => {");
  expect(caught).toContain('throw new NetworkError("Fetch failed", { cause })');
  expect(caught).toContain("if (!response.ok) throw new HttpError(response.status)");
  for (const index of [1, 2, 3]) {
    const frame = walkthrough.frames[index];
    expect(frame?.group).toBe("plain-fetch");
    expect(frame?.prose).toHaveLength(index);
    expect(frame?.explanation).toBe(frame?.prose?.at(-1)?.text);
    if (index > 1) {
      expect(frame?.prose?.slice(0, -1)).toEqual(walkthrough.frames[index - 1]?.prose);
    }
  }
  for (const index of [7, 8, 9]) {
    const frame = walkthrough.frames[index];
    expect(frame?.group).toBe("retry-policy");
    expect(frame?.prose).toHaveLength(index - 6);
    expect(frame?.explanation).toBe(frame?.prose?.at(-1)?.text);
    if (index > 7) {
      expect(frame?.prose?.slice(0, -1)).toEqual(walkthrough.frames[index - 1]?.prose);
    }
  }
  expect(walkthrough.frames[9]?.focus).toEqual(["limit"]);
  expect(walkthrough.frames[9]?.code).toContain("Schedule.upTo({ times: 3 })");
  expect(walkthrough.frames[9]?.code).not.toContain("const get");
  expect(walkthrough.frames[9]?.code).not.toContain("../shared/errors");
  expect(walkthrough.frames[10]?.code).toContain(
    "Effect.retry({ schedule: retryPolicy, while: retryable })",
  );
  expect(walkthrough.frames[11]?.code).toContain("Effect.retry({ times: 1, while: retryable })");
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

it("rejects duplicate paragraphs and changing paragraph identities", async () => {
  const frame = day01Frames[1];
  if (!frame) {
    throw new Error("Missing plain fetch frame");
  }
  const paragraph = { id: "paragraph", text: "Fetch returns a Response." };
  await expect(
    compile("Duplicate prose", [{ ...frame, prose: [paragraph, paragraph] }]),
  ).rejects.toThrow("Duplicate paragraph");
  await expect(
    compile("Unstable prose", [
      { ...frame, prose: [paragraph] },
      { ...frame, prose: [{ ...paragraph, text: "Fetch rejects on a lost connection." }] },
    ]),
  ).rejects.toThrow("Paragraph paragraph changes text");
});
